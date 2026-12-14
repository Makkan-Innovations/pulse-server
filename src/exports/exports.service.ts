import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { getResponsePolicy } from '../responses/response-policy';

type ExportQuestion = {
  id: string;
  label: string;
};

@Injectable()
export class ExportsService {
  constructor(private readonly prisma: PrismaService) {}

  // One row per response, oldest first: submission time, respondent name and email
  // (non-anonymous forms only), then one column per question in form order.
  async getExportData(formId: string, userId: string, isAdmin: boolean) {
    const form = await this.prisma.form.findFirst({
      where: { id: formId, deletedAt: null },
      select: {
        id: true,
        ownerId: true,
        settings: true,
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

    const includeRespondent = !this.isAnonymous(form.settings);
    return {
      filename: `responses-${form.id}`,
      headers: [
        'Submitted at',
        ...(includeRespondent ? ['Respondent name', 'Respondent email'] : []),
        ...form.questions.map((question) => question.label),
      ],
      rows: this.responseRows(form.id, form.questions, includeRespondent),
    };
  }

  // Unreadable settings fall back to anonymous so identities are never exported by mistake.
  private isAnonymous(settings: unknown): boolean {
    try {
      return getResponsePolicy(settings as never).allowAnonymous;
    } catch {
      return true;
    }
  }

  private async *responseRows(
    formId: string,
    questions: ExportQuestion[],
    includeRespondent: boolean,
  ): AsyncGenerator<unknown[]> {
    let cursorId: string | undefined;

    while (true) {
      const responses = await this.prisma.response.findMany({
        where: { formId },
        orderBy: [{ submittedAt: 'asc' }, { id: 'asc' }],
        take: 500,
        ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
        include: {
          answers: true,
          ...(includeRespondent
            ? { respondent: { select: { name: true, email: true } } }
            : {}),
        },
      });
      if (responses.length === 0) return;

      for (const response of responses) {
        const answersByQuestionId = new Map(
          response.answers.map((answer) => [answer.questionId, answer.value]),
        );
        const respondent = (response as { respondent?: { name: string; email: string } | null })
          .respondent;
        yield [
          response.submittedAt.toISOString(),
          ...(includeRespondent ? [respondent?.name ?? '', respondent?.email ?? ''] : []),
          ...questions.map((question) =>
            formatAnswer(answersByQuestionId.get(question.id)),
          ),
        ];
      }

      cursorId = responses[responses.length - 1].id;
      if (responses.length < 500) return;
    }
  }
}

// File uploads become "name (url)" so the export stays readable; other values pass through.
function formatAnswer(value: unknown): unknown {
  if (value === undefined || value === null) return '';
  if (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((item) => item && typeof item === 'object' && 'url' in item)
  ) {
    return value
      .map((file) => {
        const { name, url } = file as { name?: unknown; url?: unknown };
        return typeof name === 'string' ? `${name} (${String(url)})` : String(url);
      })
      .join('; ');
  }
  return value;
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
