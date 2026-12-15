import { ForbiddenException, ServiceUnavailableException } from '@nestjs/common';
import { QuestionType } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AnalysisService, FORM_INSIGHTS_KIND } from './analysis.service';
import { MlClientService } from './ml-client.service';

describe('AnalysisService', () => {
  const prisma = {
    form: { findFirst: jest.fn() },
    response: { count: jest.fn() },
    answer: { count: jest.fn(), findMany: jest.fn() },
    analysis: { findFirst: jest.fn(), create: jest.fn() },
  };
  const ml = {
    isEnabled: jest.fn(),
    predictBatch: jest.fn(),
    summarize: jest.fn(),
    themes: jest.fn(),
  };
  const service = new AnalysisService(
    prisma as unknown as PrismaService,
    ml as unknown as MlClientService,
  );
  const formId = '00000000-0000-4000-8000-000000000001';
  const ownerId = '00000000-0000-4000-8000-000000000002';
  const questions = [
    { id: 'q-text', label: 'What could we improve?', type: QuestionType.LONG_TEXT, config: {} },
    { id: 'q-email', label: 'Email', type: QuestionType.SHORT_TEXT, config: { format: 'email' } },
    { id: 'q-rating', label: 'Rating', type: QuestionType.RATING, config: {} },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    ml.isEnabled.mockReturnValue(true);
    prisma.form.findFirst.mockResolvedValue({ id: formId, ownerId, questions });
    prisma.response.count.mockResolvedValue(3);
    prisma.analysis.create.mockImplementation(async ({ data }) => ({
      id: 'a1',
      createdAt: new Date('2026-12-14T09:00:00Z'),
      results: data.results,
    }));
  });

  it('reports analysis as switched off without an ML service', async () => {
    ml.isEnabled.mockReturnValue(false);

    await expect(service.getLatest(formId, ownerId, false))
      .resolves.toEqual({ enabled: false, analysis: null });
    await expect(service.run(formId, ownerId, false))
      .rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('only lets the owner or an admin see analysis', async () => {
    await expect(service.getLatest(formId, 'someone-else', false))
      .rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.getLatest(formId, 'someone-else', true)).resolves.toBeDefined();
  });

  it('analyses open-text answers only and saves the result', async () => {
    prisma.answer.count.mockResolvedValue(3);
    // Newest first, as the query orders them
    prisma.answer.findMany.mockResolvedValue([
      { value: 'Checkout kept failing.' },
      { value: '   ' },
      { value: 'Great dashboard.' },
    ]);
    ml.predictBatch.mockResolvedValue([
      { sentiment: 'positive', score: 0.95 },
      { sentiment: 'negative', score: 0.97 },
    ]);
    ml.summarize.mockResolvedValue({ summary: 'Mixed.', highlights: ['Mixed.'], mode: 'live' });
    ml.themes.mockResolvedValue([{ label: 'checkout', count: 1, answers: ['Checkout kept failing.'] }]);

    const result = await service.run(formId, ownerId, false);

    expect(prisma.answer.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.answer.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { questionId: 'q-text' },
    }));
    expect(ml.predictBatch).toHaveBeenCalledWith(['Great dashboard.', 'Checkout kept failing.']);
    expect(prisma.analysis.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ formId, ownerId, kind: FORM_INSIGHTS_KIND }),
    });
    expect(result.analysis).toMatchObject({
      stale: false,
      responseCount: 3,
      sentiment: { positive: 1, neutral: 0, negative: 1 },
      questions: [{
        questionId: 'q-text',
        answerCount: 3,
        analysedCount: 2,
        flaggedNegative: [{ text: 'Checkout kept failing.', score: 0.97 }],
      }],
    });
  });

  it('skips the ML service for questions with no text answers', async () => {
    prisma.answer.count.mockResolvedValue(0);
    prisma.answer.findMany.mockResolvedValue([]);

    const result = await service.run(formId, ownerId, false);

    expect(ml.predictBatch).not.toHaveBeenCalled();
    expect(result.analysis.questions[0]).toMatchObject({ analysedCount: 0, summary: '' });
  });

  it('marks saved analysis stale when responses changed', async () => {
    prisma.analysis.findFirst.mockResolvedValue({
      id: 'a1',
      createdAt: new Date(),
      results: { responseCount: 2, mode: 'live', sentiment: {}, questions: [] },
    });

    const result = await service.getLatest(formId, ownerId, false);

    expect(result.analysis).toMatchObject({ stale: true, responseCount: 2 });
  });
});
