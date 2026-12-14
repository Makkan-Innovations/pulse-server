import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, UnauthorizedException, } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { isEmail } from 'class-validator';
import { v2 as cloudinary } from 'cloudinary';
import { FormStatus, Prisma, QuestionType } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ListResponsesQueryDto } from './dto/list-responses-query.dto';
import { SubmitResponseDto } from './dto/submit-response.dto';
import { getRespondentVisibility, getResponsePolicy } from './response-policy';

type QuestionForValidation = {
  id: string;
  type: QuestionType;
  label: string;
  required: boolean;
  config: Prisma.JsonValue;
};

type QuestionSummaryAccumulator = {
  questionId: string;
  label: string;
  type: QuestionType;
  answerCount: number;
  optionCounts: Map<string, number>;
  ratingSum: number;
  ratingCount: number;
  ratingMin: number | null;
  ratingMax: number | null;
  fileCount: number;
};

@Injectable()
export class ResponsesService {
  constructor(private readonly prisma: PrismaService) {}

  // Get a summary of responses for a specific form, including counts and statistics for each question
  async summary(formId: string, userId: string, isAdmin: boolean) {
    const form = await this.findManageableForm(formId, userId, isAdmin);
    return this.buildSummary(form);
  }

  private async buildSummary(form: {
    id: string;
    questions: { id: string; label: string; type: QuestionType; config: Prisma.JsonValue }[];
  }) {
    const formId = form.id;
    const responseCountPromise = this.prisma.response.count({ where: { formId } });
    const questionStats = form.questions.map<QuestionSummaryAccumulator>((question) => {
      const config = this.asConfig(question.config);
      const options = question.type === QuestionType.MULTIPLE_CHOICE
        ? this.stringArrayConfig(config, 'options') ?? []
        : [];
      return {
        questionId: question.id,
        label: question.label,
        type: question.type,
        answerCount: 0,
        optionCounts: new Map(options.map((option) => [option, 0])),
        ratingSum: 0,
        ratingCount: 0,
        ratingMin: null,
        ratingMax: null,
        fileCount: 0,
      };
    });
    const statsByQuestionId = new Map(
      questionStats.map((stats) => [stats.questionId, stats]),
    );

    let cursorId: string | undefined;
    while (true) {
      const batch = await this.prisma.answer.findMany({
        where: { response: { is: { formId } } },
        select: { id: true, questionId: true, value: true },
        orderBy: { id: 'asc' },
        take: 500,
        ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
      });
      if (batch.length === 0) break;

      for (const answer of batch) {
        const stats = statsByQuestionId.get(answer.questionId);
        if (!stats) continue;
        stats.answerCount++;

        if (stats.type === QuestionType.MULTIPLE_CHOICE) {
          // The API stores a list of selections; older seeded data stores a single string.
          const selections = Array.isArray(answer.value) ? answer.value : [answer.value];
          for (const selected of selections) {
            if (typeof selected === 'string' && stats.optionCounts.has(selected)) {
              stats.optionCounts.set(selected, stats.optionCounts.get(selected)! + 1);
            }
          }
        } else if (
          stats.type === QuestionType.RATING &&
          typeof answer.value === 'number' &&
          Number.isFinite(answer.value)
        ) {
          stats.ratingSum += answer.value;
          stats.ratingCount++;
          stats.ratingMin = stats.ratingMin === null
            ? answer.value
            : Math.min(stats.ratingMin, answer.value);
          stats.ratingMax = stats.ratingMax === null
            ? answer.value
            : Math.max(stats.ratingMax, answer.value);
        } else if (stats.type === QuestionType.FILE_UPLOAD && Array.isArray(answer.value)) {
          stats.fileCount += answer.value.length;
        }
      }

      cursorId = batch[batch.length - 1].id;
      if (batch.length < 500) break;
    }

    const responseCount = await responseCountPromise;

    return {
      formId,
      responseCount,
      questions: questionStats.map((questionStat) => {
        const stats: Record<string, unknown> = {};
        if (questionStat.type === QuestionType.MULTIPLE_CHOICE) {
          stats.optionCounts = [...questionStat.optionCounts].map(([option, count]) => ({
            option,
            count,
          }));
        } else if (questionStat.type === QuestionType.RATING) {
          stats.average = questionStat.ratingCount
            ? Number((questionStat.ratingSum / questionStat.ratingCount).toFixed(2))
            : null;
          stats.min = questionStat.ratingMin;
          stats.max = questionStat.ratingMax;
        } else if (questionStat.type === QuestionType.FILE_UPLOAD) {
          stats.fileCount = questionStat.fileCount;
        }

        return {
          questionId: questionStat.questionId,
          label: questionStat.label,
          type: questionStat.type,
          answerCount: questionStat.answerCount,
          stats,
        };
      }),
    };
  }

  async list(
    formId: string,
    userId: string,
    isAdmin: boolean,
    query: ListResponsesQueryDto,
  ) {
    const form = await this.findManageableForm(formId, userId, isAdmin);
    const isAnonymous = this.isAnonymousForm(form.settings);
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const [total, responses] = await Promise.all([
      this.prisma.response.count({ where: { formId } }),
      this.prisma.response.findMany({
        where: { formId },
        orderBy: { submittedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          answers: true,
          respondent: { select: { id: true, name: true, email: true } },
        },
      }),
    ]);

    return {
      // Anonymous forms never reveal who responded, even where older responses stored an ID.
      items: responses.map((response) => ({
        ...response,
        respondentId: isAnonymous ? null : response.respondentId,
        respondent: isAnonymous ? null : response.respondent,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // The signed-in user's own responses, when the form owner allows respondents to see them
  async mine(formId: string, userId: string) {
    const form = await this.findRespondentVisibleForm(formId);
    const visibility = getRespondentVisibility(form.settings);
    if (this.isAnonymousForm(form.settings)) {
      throw new ForbiddenException(
        'Anonymous forms do not record who responded, so your answers cannot be shown',
      );
    }
    if (!visibility.showOwnAnswers) {
      throw new ForbiddenException('The form owner has not allowed respondents to view their answers');
    }

    const responses = await this.prisma.response.findMany({
      where: { formId, respondentId: userId },
      orderBy: { submittedAt: 'desc' },
      select: {
        id: true,
        submittedAt: true,
        answers: { select: { questionId: true, value: true } },
      },
    });

    return {
      formId,
      items: responses.map((response) => {
        const valuesByQuestionId = new Map(
          response.answers.map((answer) => [answer.questionId, answer.value]),
        );
        return {
          id: response.id,
          submittedAt: response.submittedAt,
          answers: form.questions
            .filter((question) => valuesByQuestionId.has(question.id))
            .map((question) => ({
              questionId: question.id,
              label: question.label,
              type: question.type,
              value: valuesByQuestionId.get(question.id),
            })),
        };
      }),
    };
  }

  // Aggregate results for respondents. Only counts and averages: individual text answers and files are never included.
  async results(formId: string, userId?: string) {
    const form = await this.findRespondentVisibleForm(formId);
    if (!getRespondentVisibility(form.settings).showResultsToRespondents) {
      throw new ForbiddenException('The form owner has not published results to respondents');
    }

    // On signed-in forms, only people who responded may see results. Anonymous forms cannot check this.
    if (!this.isAnonymousForm(form.settings)) {
      if (!userId) {
        throw new UnauthorizedException('Sign in to view the results of this form');
      }
      const responded = await this.prisma.response.findFirst({
        where: { formId, respondentId: userId },
        select: { id: true },
      });
      if (!responded) {
        throw new ForbiddenException('Results are only shown to people who responded');
      }
    }

    const summary = await this.buildSummary(form);
    return {
      ...summary,
      questions: summary.questions.map(({ stats, ...question }) => ({
        ...question,
        stats: question.type === QuestionType.FILE_UPLOAD ? {} : stats,
      })),
    };
  }

  private async findRespondentVisibleForm(formId: string) {
    const form = await this.prisma.form.findFirst({
      where: { id: formId, deletedAt: null, status: { not: FormStatus.DRAFT } },
      select: {
        id: true,
        settings: true,
        questions: {
          orderBy: { position: 'asc' },
          select: { id: true, label: true, type: true, config: true },
        },
      },
    });
    if (!form) throw new NotFoundException('Form not found');
    return form;
  }

  private async findManageableForm(formId: string, userId: string, isAdmin: boolean) {
    const form = await this.prisma.form.findFirst({
      where: { id: formId, deletedAt: null },
      select: {
        id: true,
        ownerId: true,
        settings: true,
        questions: {
          orderBy: { position: 'asc' },
          select: { id: true, label: true, type: true, config: true },
        },
      },
    });

    if (!form) throw new NotFoundException('Form not found');
    if (!isAdmin && form.ownerId !== userId) {
      throw new ForbiddenException('You do not have access to this form');
    }
    return form;
  }

  // Submit a response to a specific form, validating the answers against the form's questions and settings
  async submit(formId: string, dto: SubmitResponseDto, userId?: string) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM forms WHERE id = ${formId}::uuid FOR UPDATE`;

      const form = await tx.form.findFirst({
        where: { id: formId, deletedAt: null },
        include: { questions: { orderBy: { position: 'asc' } } },
      });

      if (!form) throw new NotFoundException('Form not found');
      if (form.status === FormStatus.CLOSED) {
        throw new BadRequestException(
          'This form is closed and no longer accepts responses',
        );
      }
      if (form.status !== FormStatus.PUBLISHED) {
        throw new BadRequestException('Responses can only be submitted to published forms');
      }

      const policy = getResponsePolicy(form.settings);
      if (policy.requiresIdentity && !userId) {
        throw new UnauthorizedException(
          'Sign in is required to submit a response to this form',
        );
      }

      const deadline = this.getDeadline(form.settings);
      if (deadline && deadline.getTime() <= Date.now()) {
        throw new BadRequestException(
          'The deadline for this form has passed',
        );
      }

      // Check eligibility before validating answers so a repeat respondent gets the real reason first.
      if (policy.oneResponse && userId) {
        const existingResponse = await tx.response.findFirst({
          where: { formId, respondentId: userId },
          select: { id: true },
        });
        if (existingResponse) {
          throw new ConflictException('You have already submitted a response to this form');
        }
      }

      const questions = form.questions as QuestionForValidation[];
      const questionsById = new Map(questions.map((question) => [question.id, question]));
      const answersByQuestionId = new Map<string, unknown>();
      const errors: string[] = [];

      for (const answer of dto.answers) {
        if (answersByQuestionId.has(answer.questionId)) {
          errors.push(`Question ${answer.questionId}: duplicate answer`);
          continue;
        }
        if (!questionsById.has(answer.questionId)) {
          errors.push(`Question ${answer.questionId}: does not belong to this form`);
          continue;
        }
        answersByQuestionId.set(answer.questionId, answer.value);
      }

      const validatedAnswers: { questionId: string; value: Prisma.InputJsonValue }[] = [];
      for (const question of questions) {
        const hasAnswer = answersByQuestionId.has(question.id);
        if (!hasAnswer) {
          if (question.required) {
            errors.push(`Question ${question.id} (${question.label}): answer is required`);
          }
          continue;
        }

        const value = answersByQuestionId.get(question.id);
        if (this.isEmpty(value)) {
          if (question.required) {
            errors.push(`Question ${question.id} (${question.label}): answer is required`);
          }
          continue;
        }
 
        const validationError = this.validateAnswer(formId, question, value);
        if (validationError) {
          errors.push(`Question ${question.id} (${question.label}): ${validationError}`);
          continue;
        }

        validatedAnswers.push({
          questionId: question.id,
          value: value as Prisma.InputJsonValue,
        });
      }

      if (errors.length > 0) throw new BadRequestException(errors);

      return tx.response.create({
        data: {
          formId: form.id,
          formVersion: form.version,
          respondentId: policy.requiresIdentity ? userId : null,
          answers: { create: validatedAnswers },
        },
        include: { answers: true },
      });
    });
  }

  private validateAnswer(
    formId: string,
    question: QuestionForValidation,
    value: unknown,
  ): string | undefined {
    const config = this.asConfig(question.config);

    switch (question.type) {
      case QuestionType.SHORT_TEXT:
      case QuestionType.LONG_TEXT: {
        if (typeof value !== 'string') {
          return 'must be a string';
        }
        const defaultLength = question.type === QuestionType.SHORT_TEXT ? 255 : 2000;
        const maxLength = this.numberConfig(config, 'maxLength') ?? defaultLength;
        if (value.length > maxLength) {
          return `must be at most ${maxLength} characters`;
        }
        if (
          question.type === QuestionType.SHORT_TEXT &&
          config.format === 'email' &&
          !isEmail(value.trim())
        ) {
          return 'must be a valid email address';
        }
        return undefined;
      }

      case QuestionType.MULTIPLE_CHOICE: {
        if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
          return 'must be a list of selected option values';
        }
        const options = this.stringArrayConfig(config, 'options');
        if (!options) {
          return 'the question has an invalid options configuration';
        }
        const selections = value as string[];
        if (new Set(selections).size !== selections.length) {
          return 'must not contain duplicate selections';
        }
        if (selections.some((selection) => !options.includes(selection))) {
          return 'contains an option that does not belong to this question';
        }

        const allowMultiple = config.allowMultiple === true;
        const min = this.numberConfig(config, 'minSelections') ?? 1;
        const max = this.numberConfig(config, 'maxSelections') ?? (allowMultiple ? options.length : 1);
        if (selections.length > 0 && selections.length < min) {
          return `must include at least ${min} selection(s)`;
        }
        if (selections.length > max || (!allowMultiple && selections.length > 1)) {
          return `must include no more than ${Math.min(max, allowMultiple ? max : 1)} selection(s)`;
        }
        return undefined;
      }

      case QuestionType.RATING: {
        if (typeof value !== 'number' || !Number.isInteger(value)) {
          return 'must be a whole number';
        }
        const min = this.numberConfig(config, 'min') ?? 1;
        const max = this.numberConfig(config, 'max') ?? 5;
        if (value < min || value > max) {
          return `must be between ${min} and ${max}`;
        }
        return undefined;
      }

      case QuestionType.FILE_UPLOAD: {
        if (!Array.isArray(value)) {
          return 'must be a list of file references';
        }
        const maxFiles = this.numberConfig(config, 'maxFiles') ?? 1;
        const maxSizeMb = this.numberConfig(config, 'maxSizeMb') ?? 5;
        const allowedTypes = this.stringArrayConfig(config, 'allowedTypes') ?? [];
        if (value.length > maxFiles) {
          return `must contain no more than ${maxFiles} file(s)`;
        }
        for (const item of value) {
          if (!item || typeof item !== 'object' || Array.isArray(item)) {
            return 'each file must include name, url, and size';
          }
          const file = item as Record<string, unknown>;
          if (Object.keys(file).some((key) => !['name', 'url', 'size'].includes(key))) {
            return 'file references cannot include unsupported fields';
          }
          if (
            typeof file.name !== 'string' ||
            file.name.trim() === '' ||
            typeof file.url !== 'string' ||
            file.url.trim() === '' ||
            typeof file.size !== 'number' ||
            !Number.isFinite(file.size) ||
            file.size < 0
          ) {
            return 'each file must include a name, url, and non-negative size';
          }
          if (!this.isUploadedFileReference(formId, question.id, {
            name: file.name as string,
            url: file.url as string,
            size: file.size as number,
          })) {
            return 'must reference a file uploaded for this question';
          }
          const extension = file.name.split('.').pop()?.toLowerCase();
          const normalizeExtension = (value: string) =>
            value === 'jpeg' ? 'jpg' : value;
          const allowed = allowedTypes.map((type) =>
            normalizeExtension(type.toLowerCase().replace(/^\./, '')),
          );
          if (!extension || !allowed.includes(normalizeExtension(extension))) {
            return `file type must be one of: ${allowedTypes.join(', ')}`;
          }
          if (file.size > maxSizeMb * 1024 * 1024) {
            return `each file must be no larger than ${maxSizeMb} MB`;
          }
        }
        return undefined;
      }
    }
  }

  private isUploadedFileReference(
    formId: string,
    questionId: string,
    file: { name: string; url: string; size: number },
  ): boolean {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    if (!cloudName || !apiKey || !apiSecret) return false;

    let url: URL;
    try {
      url = new URL(file.url);
    } catch {
      return false;
    }

    if (url.protocol !== 'https:' || url.hostname !== 'res.cloudinary.com') {
      return false;
    }

    const segments = url.pathname.split('/').filter(Boolean);
    if (
      segments.length !== 6 ||
      segments[0] !== cloudName ||
      segments[1] !== 'raw' ||
      segments[2] !== 'authenticated' ||
      !/^s--[^/]+--$/.test(segments[3]) ||
      !/^v\d+$/.test(segments[4])
    ) {
      return false;
    }

    const publicId = segments[5];
    const assetPrefix = `${formId}_${questionId}_`;
    if (!publicId.startsWith(assetPrefix)) return false;
    const metadata = publicId.slice(assetPrefix.length).match(
      /^([a-f0-9]{32})_(\d+)_([a-f0-9]{64})\.([a-z0-9]+)$/,
    );
    if (!metadata) return false;

    const [, , sizeText, fileNameHash, assetExtension] = metadata;
    const fileExtension = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (
      !Number.isSafeInteger(file.size) ||
      Number(sizeText) !== file.size ||
      fileNameHash !== createHash('sha256').update(file.name).digest('hex') ||
      assetExtension !== fileExtension
    ) {
      return false;
    }

    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    });
    const expectedUrl = cloudinary.url(publicId, {
      resource_type: 'raw',
      type: 'authenticated',
      sign_url: true,
      secure: true,
      version: Number(segments[4].slice(1)),
    });

    const expected = new URL(expectedUrl);
    const hasOnlyAnalyticsQuery = [...url.searchParams.keys()].every(
      (key) => key === '_a',
    );
    return (
      url.origin === expected.origin &&
      url.pathname === expected.pathname &&
      url.hash === '' &&
      hasOnlyAnalyticsQuery
    );
  }

  // Listing must not fail on unreadable settings; fall back to hiding identities.
  private isAnonymousForm(settings: Prisma.JsonValue): boolean {
    try {
      return getResponsePolicy(settings).allowAnonymous;
    } catch {
      return true;
    }
  }

  private isEmpty(value: unknown): boolean {
    return (
      value === undefined ||
      value === null ||
      (typeof value === 'string' && value.trim() === '') ||
      (Array.isArray(value) && value.length === 0)
    );
  }

  private getDeadline(settings: Prisma.JsonValue): Date | undefined {
    if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
      return undefined;
    }

    const deadline = (settings as Record<string, Prisma.JsonValue>).deadline;
    if (deadline === undefined || deadline === null) {
      return undefined;
    }

    if (typeof deadline !== 'string') {
      throw new BadRequestException('The form has an invalid deadline setting');
    }

    const parsedDeadline = new Date(deadline);
    if (Number.isNaN(parsedDeadline.getTime())) {
      throw new BadRequestException('The form has an invalid deadline setting');
    }

    return parsedDeadline;
  }

  private asConfig(value: Prisma.JsonValue): Record<string, unknown> {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return value as Record<string, unknown>;
    }
    return {};
  }

  private numberConfig(config: Record<string, unknown>, key: string): number | undefined {
    const value = config[key];
    return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
  }

  private stringArrayConfig(config: Record<string, unknown>, key: string): string[] | undefined {
    const value = config[key];
    return Array.isArray(value) && value.every((item) => typeof item === 'string')
      ? value
      : undefined;
  }
}
