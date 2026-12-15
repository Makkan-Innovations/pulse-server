import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Prisma, QuestionType } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MlClientService, type Sentiment, type Theme } from './ml-client.service';

/** Analysis.kind for the per-form insights report. */
export const FORM_INSIGHTS_KIND = 'form_insights';

/** Most recent answers analysed per question, to keep a run within a few minutes on CPU. */
export const MAX_ANSWERS_PER_QUESTION = 1000;

/** Confidence at which a negative answer is flagged, matching the ML service default. */
export const NEGATIVE_FLAG_THRESHOLD = 0.85;

const MAX_FLAGGED_PER_QUESTION = 10;

type SentimentCounts = Record<Sentiment, number>;

export type QuestionInsights = {
  questionId: string;
  label: string;
  type: QuestionType;
  answerCount: number;
  analysedCount: number;
  sentiment: SentimentCounts;
  summary: string;
  highlights: string[];
  themes: Theme[];
  flaggedNegative: { text: string; score: number }[];
};

export type FormInsights = {
  responseCount: number;
  mode: 'live' | 'mock';
  sentiment: SentimentCounts;
  questions: QuestionInsights[];
};

@Injectable()
export class AnalysisService {
  private readonly logger = new Logger(AnalysisService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ml: MlClientService,
  ) {}

  // The latest saved analysis. stale is true when responses changed since it ran.
  async getLatest(formId: string, userId: string, isAdmin: boolean) {
    await this.findManageableForm(formId, userId, isAdmin);
    if (!this.ml.isEnabled()) return { enabled: false, analysis: null };

    const [latest, responseCount] = await Promise.all([
      this.prisma.analysis.findFirst({
        where: { formId, kind: FORM_INSIGHTS_KIND },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.response.count({ where: { formId } }),
    ]);
    if (!latest) return { enabled: true, analysis: null };

    return { enabled: true, analysis: this.present(latest, responseCount) };
  }

  // Runs sentiment, summary and themes over the form's open-text answers and saves the result.
  async run(formId: string, userId: string, isAdmin: boolean) {
    const form = await this.findManageableForm(formId, userId, isAdmin);
    if (!this.ml.isEnabled()) {
      throw new ServiceUnavailableException('AI analysis is not switched on for this server');
    }

    const responseCount = await this.prisma.response.count({ where: { formId } });
    const questions = form.questions.filter((question) => this.isOpenText(question));
    const insights: QuestionInsights[] = [];
    let mode: FormInsights['mode'] = 'live';

    for (const question of questions) {
      const result = await this.analyseQuestion(question);
      if (result.mode === 'mock') mode = 'mock';
      insights.push(result.insights);
    }

    const results: FormInsights = {
      responseCount,
      mode,
      sentiment: this.sumSentiment(insights.map((question) => question.sentiment)),
      questions: insights,
    };

    const saved = await this.prisma.analysis.create({
      data: {
        formId,
        ownerId: userId,
        kind: FORM_INSIGHTS_KIND,
        results: results as unknown as Prisma.InputJsonValue,
      },
    });
    this.logger.log(
      `Form analysis formId=${formId} questions=${insights.length} responses=${responseCount} mode=${mode}`,
    );

    return { enabled: true, analysis: this.present(saved, responseCount) };
  }

  private async analyseQuestion(question: { id: string; label: string; type: QuestionType }) {
    const where = { questionId: question.id };
    const [answerCount, answers] = await Promise.all([
      this.prisma.answer.count({ where }),
      this.prisma.answer.findMany({
        where,
        select: { value: true },
        orderBy: { response: { submittedAt: 'desc' } },
        take: MAX_ANSWERS_PER_QUESTION,
      }),
    ]);

    // Oldest first, so the ML service's "latest 250" slices keep the newest answers.
    const texts = answers
      .map((answer) => (typeof answer.value === 'string' ? answer.value.trim() : ''))
      .filter((text) => text.length > 0)
      .reverse();

    const empty: QuestionInsights = {
      questionId: question.id,
      label: question.label,
      type: question.type,
      answerCount,
      analysedCount: 0,
      sentiment: { positive: 0, neutral: 0, negative: 0 },
      summary: '',
      highlights: [],
      themes: [],
      flaggedNegative: [],
    };
    if (texts.length === 0) return { insights: empty, mode: 'live' as const };

    const predictions = await this.ml.predictBatch(texts);
    const summary = await this.ml.summarize(texts);
    const themes = await this.ml.themes(texts);

    const sentiment = { ...empty.sentiment };
    for (const prediction of predictions) sentiment[prediction.sentiment] += 1;

    const flaggedNegative = predictions
      .map((prediction, index) => ({ ...prediction, text: texts[index] }))
      .filter((item) => item.sentiment === 'negative' && item.score >= NEGATIVE_FLAG_THRESHOLD)
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_FLAGGED_PER_QUESTION)
      .map(({ text, score }) => ({ text, score }));

    return {
      mode: summary.mode,
      insights: {
        ...empty,
        analysedCount: texts.length,
        sentiment,
        summary: summary.summary,
        highlights: summary.highlights,
        themes,
        flaggedNegative,
      },
    };
  }

  private present(
    record: { id: string; createdAt: Date; results: Prisma.JsonValue },
    currentResponseCount: number,
  ) {
    const results = record.results as unknown as FormInsights;
    return {
      id: record.id,
      createdAt: record.createdAt,
      stale: results.responseCount !== currentResponseCount,
      ...results,
    };
  }

  // Short and long text answers, except email fields, which carry no sentiment.
  private isOpenText(question: { type: QuestionType; config: Prisma.JsonValue }): boolean {
    if (question.type === QuestionType.LONG_TEXT) return true;
    if (question.type !== QuestionType.SHORT_TEXT) return false;
    const config = question.config;
    return !(
      config &&
      typeof config === 'object' &&
      !Array.isArray(config) &&
      (config as Record<string, unknown>).format === 'email'
    );
  }

  private sumSentiment(counts: SentimentCounts[]): SentimentCounts {
    return counts.reduce(
      (total, item) => ({
        positive: total.positive + item.positive,
        neutral: total.neutral + item.neutral,
        negative: total.negative + item.negative,
      }),
      { positive: 0, neutral: 0, negative: 0 },
    );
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
}
