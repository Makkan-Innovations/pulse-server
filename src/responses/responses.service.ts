import { BadRequestException, ForbiddenException, Injectable, NotFoundException, } from '@nestjs/common';
import { v2 as cloudinary } from 'cloudinary';
import { FormStatus, Prisma, QuestionType } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ListResponsesQueryDto } from './dto/list-responses-query.dto';
import { SubmitResponseDto } from './dto/submit-response.dto';

type QuestionForValidation = {
  id: string;
  type: QuestionType;
  label: string;
  required: boolean;
  config: Prisma.JsonValue;
};

@Injectable()
export class ResponsesService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(formId: string, userId: string, isAdmin: boolean) {
    const form = await this.findManageableForm(formId, userId, isAdmin);
    const [responseCount, answers] = await Promise.all([
      this.prisma.response.count({ where: { formId } }),
      this.prisma.answer.findMany({
        where: { response: { is: { formId } } },
        select: { questionId: true, value: true },
      }),
    ]);

    return {
      formId,
      responseCount,
      questions: form.questions.map((question) => {
        const questionAnswers = answers.filter(
          (answer) => answer.questionId === question.id,
        );
        const values = questionAnswers.map((answer) => answer.value);
        const stats: Record<string, unknown> = {};

        if (question.type === QuestionType.MULTIPLE_CHOICE) {
          const config = this.asConfig(question.config);
          const options = this.stringArrayConfig(config, 'options') ?? [];
          const optionCounts = new Map(options.map((option) => [option, 0]));
          for (const value of values) {
            if (!Array.isArray(value)) continue;
            for (const selected of value) {
              if (typeof selected === 'string' && optionCounts.has(selected)) {
                optionCounts.set(selected, optionCounts.get(selected)! + 1);
              }
            }
          }
          stats.optionCounts = [...optionCounts].map(([option, count]) => ({
            option,
            count,
          }));
        } else if (question.type === QuestionType.RATING) {
          const ratings = values.filter(
            (value): value is number =>
              typeof value === 'number' && Number.isFinite(value),
          );
          stats.average = ratings.length
            ? Number((ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length).toFixed(2))
            : null;
          stats.min = ratings.length ? Math.min(...ratings) : null;
          stats.max = ratings.length ? Math.max(...ratings) : null;
        } else if (question.type === QuestionType.FILE_UPLOAD) {
          stats.fileCount = values.reduce(
            (count, value) => count + (Array.isArray(value) ? value.length : 0),
            0,
          );
        }

        return {
          questionId: question.id,
          label: question.label,
          type: question.type,
          answerCount: questionAnswers.length,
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
    await this.findManageableForm(formId, userId, isAdmin);
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const [total, responses] = await Promise.all([
      this.prisma.response.count({ where: { formId } }),
      this.prisma.response.findMany({
        where: { formId },
        orderBy: { submittedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: { answers: true },
      }),
    ]);

    return {
      items: responses,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  private async findManageableForm(formId: string, userId: string, isAdmin: boolean) {
    const form = await this.prisma.form.findFirst({
      where: { id: formId, deletedAt: null },
      select: {
        id: true,
        ownerId: true,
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

  async submit(formId: string, dto: SubmitResponseDto) {
    const form = await this.prisma.form.findFirst({
      where: { id: formId, deletedAt: null },
      include: { questions: { orderBy: { position: 'asc' } } },
    });

    if (!form) {
      throw new NotFoundException('Form not found');
    }
    if (form.status === FormStatus.CLOSED) {
      throw new BadRequestException(
        'This form is closed and no longer accepts responses',
      );
    }
    if (form.status !== FormStatus.PUBLISHED) {
      throw new BadRequestException('Responses can only be submitted to published forms');
    }

    const deadline = this.getDeadline(form.settings);
    if (deadline && deadline.getTime() <= Date.now()) {
      throw new BadRequestException(
        'The deadline for this form has passed',
      );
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

    if (errors.length > 0) {
      throw new BadRequestException(errors);
    }

    return this.prisma.response.create({
      data: {
        formId: form.id,
        formVersion: form.version,
        answers: { create: validatedAnswers },
      },
      include: { answers: true },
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
          if (!this.isUploadedFileReference(formId, question.id, file.url)) {
            return 'must reference a file uploaded for this question';
          }
          const extension = file.name.split('.').pop()?.toLowerCase();
          const allowed = allowedTypes.map((type) => type.toLowerCase().replace(/^\./, ''));
          if (!extension || !allowed.includes(extension)) {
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
    fileUrl: string,
  ): boolean {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    if (!cloudName || !apiKey || !apiSecret) return false;

    let url: URL;
    try {
      url = new URL(fileUrl);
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
    if (!publicId.startsWith(`${formId}_${questionId}_`)) return false;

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

    return url.toString() === expectedUrl;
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
