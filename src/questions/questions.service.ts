import { BadRequestException, Injectable, NotFoundException, } from '@nestjs/common';
import { Prisma, QuestionType, Role } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateQuestionDto } from './dto/create-question.dto';
import { ReorderQuestionsDto } from './dto/reorder-questions.dto';
import { UpdateQuestionDto } from './dto/update-question.dto';

@Injectable()
export class QuestionsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(formId: string, userId: string, role: Role, dto: CreateQuestionDto) {
    await this.ensureFormAccess(formId, userId, role, true);
    const aggregate = await this.prisma.question.aggregate({
      where: { formId },
      _max: { position: true },
    });

    return this.prisma.question.create({
      data: {
        formId,
        position: (aggregate._max.position ?? 0) + 1,
        type: dto.type,
        label: dto.label,
        helpText: dto.helpText,
        required: dto.required ?? false,
        config: this.validateConfig(dto.type, dto.config),
      },
    });
  }

  async findAll(formId: string, userId: string, role: Role) {
    await this.ensureFormAccess(formId, userId, role);
    return this.prisma.question.findMany({
      where: { formId },
      orderBy: { position: 'asc' },
    });
  }

  async update(
    formId: string,
    questionId: string,
    userId: string,
    role: Role,
    dto: UpdateQuestionDto,
  ) {
    await this.ensureFormAccess(formId, userId, role, true);
    const question = await this.prisma.question.findFirst({
      where: { id: questionId, formId },
    });

    if (!question) {
      throw new NotFoundException('Question not found');
    }

    const type = dto.type ?? question.type;
    const typeChanged = dto.type !== undefined && dto.type !== question.type;
    const config = dto.config !== undefined
      ? this.validateConfig(type, dto.config)
      : typeChanged
        ? this.validateConfig(type)
        : undefined;

    return this.prisma.question.update({
      where: { id: question.id },
      data: {
        ...(dto.type !== undefined ? { type } : {}),
        ...(dto.label !== undefined ? { label: dto.label } : {}),
        ...(dto.helpText !== undefined ? { helpText: dto.helpText } : {}),
        ...(dto.required !== undefined ? { required: dto.required } : {}),
        ...(config !== undefined ? { config } : {}),
      },
    });
  }

  async remove(
    formId: string,
    questionId: string,
    userId: string,
    role: Role,
  ) {
    await this.ensureFormAccess(formId, userId, role, true);
    const question = await this.prisma.question.findFirst({
      where: { id: questionId, formId },
    });

    if (!question) {
      throw new NotFoundException('Question not found');
    }

    await this.prisma.question.delete({ where: { id: question.id } });
    return { id: question.id, deleted: true };
  }

  async reorder(
    formId: string,
    userId: string,
    role: Role,
    dto: ReorderQuestionsDto,
  ) {
    await this.ensureFormAccess(formId, userId, role, true);
    const questions = await this.prisma.question.findMany({
      where: { formId },
      select: { id: true },
    });

    const requestedIds = dto.questionIds;
    const requestedSet = new Set(requestedIds);
    if (
      requestedSet.size !== requestedIds.length ||
      requestedSet.size !== questions.length ||
      questions.some((question) => !requestedSet.has(question.id))
    ) {
      throw new BadRequestException(
        'questionIds must contain every question in this form exactly once',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      for (let index = 0; index < requestedIds.length; index++) {
        await tx.question.update({
          where: { id: requestedIds[index] },
          data: { position: -(index + 1) },
        });
      }
      for (let index = 0; index < requestedIds.length; index++) {
        await tx.question.update({
          where: { id: requestedIds[index] },
          data: { position: index + 1 },
        });
      }
    });

    return this.prisma.question.findMany({
      where: { formId },
      orderBy: { position: 'asc' },
    });
  }

  private async ensureFormAccess(formId: string, userId: string, role: Role, lockAfterResponse = false,) {
    const form = await this.prisma.form.findFirst({
      where: {
        id: formId,
        deletedAt: null,
        ...(role === Role.ADMIN ? {} : { ownerId: userId }),
      },
      select: {
        id: true,
        ...(lockAfterResponse && {
          _count: { select: { responses: true } },
        }),
      },
    });

    if (!form) {
      throw new NotFoundException('Form not found');
    }

    if (lockAfterResponse && '_count' in form && form._count.responses > 0) {
      throw new BadRequestException(
        'Questions cannot be changed after the first response has been submitted.',
      );
    }
  }

  private validateConfig(
    type: QuestionType,
    config?: Prisma.InputJsonObject,
  ): Prisma.InputJsonObject {
    const values: Record<string, unknown> = config ? { ...config } : {};
    const checkKeys = (allowed: string[]) => {
      for (const key of Object.keys(values)) {
        if (!allowed.includes(key)) {
          throw new BadRequestException(
            `config.${key} is not supported for ${type}`,
          );
        }
      }
    };
    const positiveInteger = (key: string, value: unknown): number => {
      if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
        throw new BadRequestException(`config.${key} must be a positive integer`);
      }
      return value;
    };
    const nonNegativeInteger = (key: string, value: unknown): number => {
      if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
        throw new BadRequestException(`config.${key} must be a non-negative integer`);
      }
      return value;
    };
    const stringList = (key: string, value: unknown): string[] => {
      if (
        !Array.isArray(value) ||
        value.length === 0 ||
        value.some((item) => typeof item !== 'string' || item.trim() === '')
      ) {
        throw new BadRequestException(`config.${key} must be a non-empty list of strings`);
      }
      const result = value as string[];
      if (new Set(result).size !== result.length) {
        throw new BadRequestException(`config.${key} must not contain duplicates`);
      }
      return result;
    };

    switch (type) {
      case QuestionType.SHORT_TEXT: {
        checkKeys(['maxLength', 'placeholder', 'format']);
        const maxLength = values.maxLength === undefined
          ? 255
          : positiveInteger('maxLength', values.maxLength);
        if (values.placeholder !== undefined && typeof values.placeholder !== 'string') {
          throw new BadRequestException('config.placeholder must be a string');
        }
        if (values.format !== undefined && values.format !== 'email') {
          throw new BadRequestException('config.format must be "email" when set');
        }
        return {
          maxLength,
          ...(values.placeholder !== undefined
            ? { placeholder: values.placeholder as string }
            : {}),
          ...(values.format !== undefined ? { format: 'email' } : {}),
        };
      }
      case QuestionType.LONG_TEXT: {
        checkKeys(['maxLength']);
        return {
          maxLength: values.maxLength === undefined
            ? 2000
            : positiveInteger('maxLength', values.maxLength),
        };
      }
      case QuestionType.MULTIPLE_CHOICE: {
        checkKeys(['options', 'allowMultiple', 'minSelections', 'maxSelections']);
        const options = stringList('options', values.options);
        const allowMultiple = values.allowMultiple ?? false;
        if (typeof allowMultiple !== 'boolean') {
          throw new BadRequestException('config.allowMultiple must be a boolean');
        }
        const minSelections = values.minSelections === undefined
          ? 1
          : nonNegativeInteger('minSelections', values.minSelections);
        const maxSelections = values.maxSelections === undefined
          ? (allowMultiple ? options.length : 1)
          : positiveInteger('maxSelections', values.maxSelections);
        if (
          minSelections > maxSelections ||
          maxSelections > options.length ||
          (!allowMultiple && maxSelections > 1)
        ) {
          throw new BadRequestException(
            'config selection limits must satisfy minSelections <= maxSelections <= option count; maxSelections must be 1 when allowMultiple is false',
          );
        }
        return { options, allowMultiple, minSelections, maxSelections };
      }
      case QuestionType.RATING: {
        checkKeys(['min', 'max', 'minLabel', 'maxLabel']);
        const min = values.min === undefined ? 1 : nonNegativeInteger('min', values.min);
        const max = values.max === undefined ? 5 : positiveInteger('max', values.max);
        if (min >= max) {
          throw new BadRequestException('config.min must be less than config.max');
        }
        for (const key of ['minLabel', 'maxLabel']) {
          if (values[key] !== undefined && typeof values[key] !== 'string') {
            throw new BadRequestException(`config.${key} must be a string`);
          }
        }
        return {
          min,
          max,
          ...(values.minLabel !== undefined ? { minLabel: values.minLabel as string } : {}),
          ...(values.maxLabel !== undefined ? { maxLabel: values.maxLabel as string } : {}),
        };
      }
      case QuestionType.FILE_UPLOAD: {
        checkKeys(['allowedTypes', 'maxSizeMb', 'maxFiles']);
        const allowedTypes = stringList('allowedTypes', values.allowedTypes);
        const maxSizeMb = values.maxSizeMb ?? 5;
        if (typeof maxSizeMb !== 'number' || !Number.isFinite(maxSizeMb) || maxSizeMb <= 0) {
          throw new BadRequestException('config.maxSizeMb must be a positive number');
        }
        const maxFiles = values.maxFiles === undefined
          ? 1
          : positiveInteger('maxFiles', values.maxFiles);
        return { allowedTypes, maxSizeMb, maxFiles };
      }
    }

    throw new BadRequestException(`Unsupported question type: ${type}`);
  }
}
