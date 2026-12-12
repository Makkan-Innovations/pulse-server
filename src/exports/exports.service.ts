import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

type ExportQuestion = {
  id: string;
  label: string;
};

@Injectable()
export class ExportsService {
  constructor(private readonly prisma: PrismaService) {}

  async getExportData(formId: string, userId: string, isAdmin: boolean) {
    const form = await this.prisma.form.findFirst({
      where: { id: formId, deletedAt: null },
      select: {
        id: true,
        ownerId: true,
        questions: {
          orderBy: { position: 'asc' },
          select: { id: true, label: true },
        },
      },
    });

    if (!form) throw new NotFoundException('Form not found');
    if (!isAdmin && form.ownerId !== userId) {
      throw new ForbiddenException('You do not have access to this form');
    }

    return {
      filename: `responses-${form.id}`,
      headers: form.questions.map((question) => question.label),
      rows: this.responseRows(form.id, form.questions),
    };
  }

  private async *responseRows(
    formId: string,
    questions: ExportQuestion[],
  ): AsyncGenerator<unknown[]> {
    let cursorId: string | undefined;

    while (true) {
      const responses = await this.prisma.response.findMany({
        where: { formId },
        orderBy: { id: 'asc' },
        take: 500,
        ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
        include: { answers: true },
      });
      if (responses.length === 0) return;

      for (const response of responses) {
        const answersByQuestionId = new Map(
          response.answers.map((answer) => [answer.questionId, answer.value]),
        );
        yield questions.map((question) =>
          answersByQuestionId.get(question.id) ?? '',
        );
      }

      cursorId = responses[responses.length - 1].id;
      if (responses.length < 500) return;
    }
  }
}

export function toExcelCellValue(value: unknown): string | number | boolean {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (
    Array.isArray(value) &&
    value.every((item) => item === null || ['string', 'number', 'boolean'].includes(typeof item))
  ) {
    return value.map((item) => item === null ? '' : String(item)).join('; ');
  }
  return JSON.stringify(value) ?? '';
}

export function encodeCsvCell(value: unknown): string {
  let text: string;
  if (value === null || value === undefined) {
    text = '';
  } else if (
    Array.isArray(value) &&
    value.every((item) => item === null || ['string', 'number', 'boolean'].includes(typeof item))
  ) {
    text = value.map((item) => item === null ? '' : String(item)).join('; ');
  } else if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    text = String(value);
  } else {
    text = JSON.stringify(value) ?? '';
  }

  const isNumber = typeof value === 'number' && Number.isFinite(value);
  if (
    !isNumber &&
    (/^[\t\r]/.test(text) || /^[\u0000-\u0020]*[=+\-@]/.test(text))
  ) {
    text = `'${text}`;
  }

  return `"${text.replace(/"/g, '""')}"`;
}

export function encodeCsvRow(values: unknown[]): string {
  return `${values.map(encodeCsvCell).join(',')}\r\n`;
}
