import { BadRequestException, ConflictException, ForbiddenException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { v2 as cloudinary } from 'cloudinary';
import { createHash } from 'node:crypto';
import { FormStatus, QuestionType } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ResponsesService } from './responses.service';

describe('ResponsesService', () => {
  const prisma = {
    $transaction: jest.fn(),
    form: { findFirst: jest.fn() },
    response: { create: jest.fn(), count: jest.fn(), findMany: jest.fn(), findFirst: jest.fn() },
    answer: { findMany: jest.fn() },
  };
  const transaction = {
    $queryRaw: jest.fn(),
    form: { findFirst: prisma.form.findFirst },
    response: {
      findFirst: jest.fn(),
      create: prisma.response.create,
    },
  };
  const service = new ResponsesService(prisma as unknown as PrismaService);
  const originalCloudinaryEnv = {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET,
  };
  const formId = '00000000-0000-4000-8000-000000000001';
  const questionIds = {
    shortText: '00000000-0000-4000-8000-000000000101',
    longText: '00000000-0000-4000-8000-000000000102',
    multipleChoice: '00000000-0000-4000-8000-000000000103',
    rating: '00000000-0000-4000-8000-000000000104',
    fileUpload: '00000000-0000-4000-8000-000000000105',
  };

  const questions = [
    {
      id: questionIds.shortText,
      type: QuestionType.SHORT_TEXT,
      label: 'Name',
      required: true,
      config: { maxLength: 5 },
    },
    {
      id: questionIds.longText,
      type: QuestionType.LONG_TEXT,
      label: 'Comments',
      required: true,
      config: { maxLength: 10 },
    },
    {
      id: questionIds.multipleChoice,
      type: QuestionType.MULTIPLE_CHOICE,
      label: 'Selected channels',
      required: true,
      config: {
        options: ['Email', 'Social'],
        allowMultiple: true,
        minSelections: 1,
        maxSelections: 2,
      },
    },
    {
      id: questionIds.rating,
      type: QuestionType.RATING,
      label: 'Rating',
      required: true,
      config: { min: 1, max: 5 },
    },
    {
      id: questionIds.fileUpload,
      type: QuestionType.FILE_UPLOAD,
      label: 'Attachment',
      required: true,
      config: { allowedTypes: ['pdf'], maxSizeMb: 1, maxFiles: 1 },
    },
  ];

  const fileReference = (name: string, size = 512) => {
    const extension = name.split('.').pop()!.toLowerCase();
    const nameHash = createHash('sha256').update(name).digest('hex');
    const publicId = `${formId}_${questionIds.fileUpload}_${'a'.repeat(32)}_${size}_${nameHash}.${extension}`;
    return {
      name,
      url: cloudinary.url(publicId, {
        cloud_name: 'test-cloud',
        api_secret: 'test-secret',
        resource_type: 'raw',
        type: 'authenticated',
        sign_url: true,
        secure: true,
        version: 1731812345,
      }),
      size,
    };
  };
  const validAnswers = [
    { questionId: questionIds.shortText, value: 'Ava' },
    { questionId: questionIds.longText, value: 'Looks good' },
    { questionId: questionIds.multipleChoice, value: ['Email', 'Social'] },
    { questionId: questionIds.rating, value: 5 },
    {
      questionId: questionIds.fileUpload,
      value: [fileReference('report.pdf')],
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.CLOUDINARY_CLOUD_NAME = 'test-cloud';
    process.env.CLOUDINARY_API_KEY = 'test-key';
    process.env.CLOUDINARY_API_SECRET = 'test-secret';
    prisma.$transaction.mockImplementation((callback) => callback(transaction));
    transaction.$queryRaw.mockResolvedValue([]);
    transaction.response.findFirst.mockResolvedValue(null);
    prisma.form.findFirst.mockResolvedValue({
      id: formId,
      status: FormStatus.PUBLISHED,
      version: 3,
      settings: { deadline: null, allowAnonymous: true },
      questions,
    });
    prisma.response.create.mockResolvedValue({
      id: '00000000-0000-4000-8000-000000000201',
      answers: [],
    });
  });

  afterAll(() => {
    if (originalCloudinaryEnv.cloudName === undefined) delete process.env.CLOUDINARY_CLOUD_NAME;
    else process.env.CLOUDINARY_CLOUD_NAME = originalCloudinaryEnv.cloudName;
    if (originalCloudinaryEnv.apiKey === undefined) delete process.env.CLOUDINARY_API_KEY;
    else process.env.CLOUDINARY_API_KEY = originalCloudinaryEnv.apiKey;
    if (originalCloudinaryEnv.apiSecret === undefined) delete process.env.CLOUDINARY_API_SECRET;
    else process.env.CLOUDINARY_API_SECRET = originalCloudinaryEnv.apiSecret;
  });

  it('validates and stores answers for all five question types', async () => {
    await service.submit(formId, { answers: validAnswers });

    expect(prisma.response.create).toHaveBeenCalledWith({
      data: {
        formId,
        formVersion: 3,
        respondentId: null,
        answers: { create: validAnswers },
      },
      include: { answers: true },
    });
  });

  it('returns a question-specific validation error for every invalid answer', async () => {
    const invalidAnswers = [
      { questionId: questionIds.shortText, value: 'Way too long' },
      { questionId: questionIds.longText, value: 'This comment is too long' },
      { questionId: questionIds.multipleChoice, value: ['Other'] },
      { questionId: questionIds.rating, value: 6 },
      {
        questionId: questionIds.fileUpload,
        value: [fileReference('script.exe', 10)],
      },
    ];

    let thrown: unknown;
    try {
      await service.submit(formId, { answers: invalidAnswers });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(BadRequestException);
    const errorBody = JSON.stringify((thrown as BadRequestException).getResponse());
    for (const id of Object.values(questionIds)) {
      expect(errorBody).toContain(id);
    }
    expect(errorBody).toContain('must be at most 5 characters');
    expect(errorBody).toContain('must be at most 10 characters');
    expect(errorBody).toContain('does not belong to this question');
    expect(errorBody).toContain('must be between 1 and 5');
    expect(errorBody).toContain('file type must be one of: pdf');
    expect(prisma.response.create).not.toHaveBeenCalled();
  });

  it('reports missing required answers by question', async () => {
    let thrown: unknown;
    try {
      await service.submit(formId, { answers: [] });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(BadRequestException);
    const errorBody = JSON.stringify((thrown as BadRequestException).getResponse());
    for (const { id } of questions) {
      expect(errorBody).toContain(`${id} (`,);
    }
    expect(errorBody).toContain('answer is required');
    expect(prisma.response.create).not.toHaveBeenCalled();
  });

  it('rejects duplicate answers and question IDs from another form', async () => {
    const foreignQuestionId = '00000000-0000-4000-8000-000000000999';
    let thrown: unknown;
    try {
      await service.submit(formId, {
        answers: [
          { questionId: questionIds.shortText, value: 'Ava' },
          { questionId: questionIds.shortText, value: 'Another' },
          { questionId: foreignQuestionId, value: 'Other' },
        ],
      });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(BadRequestException);
    const errorBody = JSON.stringify((thrown as BadRequestException).getResponse());
    expect(errorBody).toContain('duplicate answer');
    expect(errorBody).toContain('does not belong to this form');
    expect(prisma.response.create).not.toHaveBeenCalled();
  });

  it('rejects submissions to draft forms', async () => {
    prisma.form.findFirst.mockResolvedValue({
      id: formId,
      status: FormStatus.DRAFT,
      version: 1,
      settings: { deadline: null, allowAnonymous: true },
      questions,
    });

    await expect(service.submit(formId, { answers: validAnswers }))
      .rejects.toThrow('Responses can only be submitted to published forms');
    expect(prisma.response.create).not.toHaveBeenCalled();
  });

  it('rejects submissions to closed forms with a clear message', async () => {
    prisma.form.findFirst.mockResolvedValue({
      id: formId,
      status: FormStatus.CLOSED,
      version: 1,
      settings: { deadline: null, allowAnonymous: true },
      questions,
    });

    await expect(service.submit(formId, { answers: validAnswers }))
      .rejects.toThrow('This form is closed and no longer accepts responses');
    expect(prisma.response.create).not.toHaveBeenCalled();
  });

  it('rejects submissions after the form deadline', async () => {
    prisma.form.findFirst.mockResolvedValue({
      id: formId,
      status: FormStatus.PUBLISHED,
      version: 1,
      settings: { deadline: '2000-01-01T00:00:00.000Z', allowAnonymous: true },
      questions,
    });

    await expect(service.submit(formId, { answers: validAnswers }))
      .rejects.toThrow('The deadline for this form has passed');
    expect(prisma.response.create).not.toHaveBeenCalled();
  });

  it('accepts submissions before the form deadline', async () => {
    prisma.form.findFirst.mockResolvedValue({
      id: formId,
      status: FormStatus.PUBLISHED,
      version: 1,
      settings: { deadline: new Date(Date.now() + 60_000).toISOString(), allowAnonymous: true },
      questions,
    });

    await service.submit(formId, { answers: validAnswers });
    expect(prisma.response.create).toHaveBeenCalled();
  });

  it('returns not found for a missing or deleted form', async () => {
    prisma.form.findFirst.mockResolvedValue(null);

    await expect(service.submit(formId, { answers: validAnswers }))
      .rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.response.create).not.toHaveBeenCalled();
  });

  const userId = '00000000-0000-4000-8000-000000000301';
  const signedInForm = (settings: Record<string, unknown>) => ({
    id: formId,
    status: FormStatus.PUBLISHED,
    version: 3,
    settings,
    questions,
  });

  it('requires sign-in for forms that are not anonymous', async () => {
    prisma.form.findFirst.mockResolvedValue(signedInForm({ allowAnonymous: false }));

    await expect(service.submit(formId, { answers: validAnswers }))
      .rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.response.create).not.toHaveBeenCalled();
  });

  it('never stores identity on anonymous forms, even when signed in', async () => {
    await service.submit(formId, { answers: validAnswers }, userId);

    expect(prisma.response.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ respondentId: null }),
    }));
  });

  it('treats older anonymous forms with one response enabled as anonymous', async () => {
    prisma.form.findFirst.mockResolvedValue(
      signedInForm({ allowAnonymous: true, oneResponse: true }),
    );

    await service.submit(formId, { answers: validAnswers });

    expect(transaction.response.findFirst).not.toHaveBeenCalled();
    expect(prisma.response.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ respondentId: null }),
    }));
  });

  it('rejects a repeat respondent before validating answers', async () => {
    prisma.form.findFirst.mockResolvedValue(
      signedInForm({ allowAnonymous: false, oneResponse: true }),
    );
    transaction.response.findFirst.mockResolvedValue({ id: 'existing' });

    await expect(service.submit(formId, { answers: [] }, userId))
      .rejects.toBeInstanceOf(ConflictException);
    expect(prisma.response.create).not.toHaveBeenCalled();
  });

  it('stores the respondent on signed-in one-response forms', async () => {
    prisma.form.findFirst.mockResolvedValue(
      signedInForm({ allowAnonymous: false, oneResponse: true }),
    );

    await service.submit(formId, { answers: validAnswers }, userId);

    expect(prisma.response.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ respondentId: userId }),
    }));
  });

  it('hides stored respondent IDs from the owner on anonymous forms', async () => {
    prisma.form.findFirst.mockResolvedValue({
      id: formId,
      ownerId: userId,
      settings: { allowAnonymous: true },
      questions: [],
    });
    prisma.response.count.mockResolvedValue(1);
    prisma.response.findMany.mockResolvedValue([
      { id: 'r1', respondentId: '00000000-0000-4000-8000-000000000999', answers: [] },
    ]);

    const result = await service.list(formId, userId, false, {});

    expect(result.items[0].respondentId).toBeNull();
  });

  it('validates email answers on email-format questions', async () => {
    const emailQuestion = {
      id: '00000000-0000-4000-8000-000000000106',
      type: QuestionType.SHORT_TEXT,
      label: 'Email',
      required: true,
      config: { maxLength: 255, format: 'email' },
    };
    prisma.form.findFirst.mockResolvedValue({
      ...signedInForm({ allowAnonymous: true }),
      questions: [emailQuestion],
    });

    await expect(service.submit(formId, {
      answers: [{ questionId: emailQuestion.id, value: 'not-an-email' }],
    })).rejects.toMatchObject({
      response: { message: [expect.stringContaining('must be a valid email address')] },
    });

    await service.submit(formId, {
      answers: [{ questionId: emailQuestion.id, value: 'ava@pulse.dev' }],
    });
    expect(prisma.response.create).toHaveBeenCalled();
  });

  it('includes respondent details on non-anonymous forms', async () => {
    const respondent = { id: userId, name: 'Ava', email: 'ava@pulse.dev' };
    prisma.form.findFirst.mockResolvedValue({
      id: formId,
      ownerId: userId,
      settings: { allowAnonymous: false },
      questions: [],
    });
    prisma.response.count.mockResolvedValue(1);
    prisma.response.findMany.mockResolvedValue([
      { id: 'r1', respondentId: userId, respondent, answers: [] },
    ]);

    const result = await service.list(formId, userId, false, {});

    expect(result.items[0]).toMatchObject({ respondentId: userId, respondent });
  });

  it('counts single-string multiple-choice answers in the summary', async () => {
    const choice = questions[2];
    prisma.form.findFirst.mockResolvedValue({
      id: formId,
      ownerId: userId,
      settings: {},
      questions: [choice],
    });
    prisma.response.count.mockResolvedValue(2);
    prisma.answer.findMany.mockResolvedValue([
      { id: 'a1', questionId: choice.id, value: 'Email' },
      { id: 'a2', questionId: choice.id, value: ['Email', 'Social'] },
    ]);

    const summary = await service.summary(formId, userId, false);

    expect(summary.questions[0].stats.optionCounts).toEqual([
      { option: 'Email', count: 2 },
      { option: 'Social', count: 1 },
    ]);
  });

  describe('respondent views', () => {
    const visibleForm = (settings: Record<string, unknown>) => ({
      id: formId,
      settings,
      questions: [questions[3], questions[4]],
    });

    it('refuses own answers unless the owner allows it', async () => {
      prisma.form.findFirst.mockResolvedValue(visibleForm({ allowAnonymous: false }));

      await expect(service.mine(formId, userId)).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('refuses own answers on anonymous forms', async () => {
      prisma.form.findFirst.mockResolvedValue(
        visibleForm({ allowAnonymous: true, showOwnAnswers: true }),
      );

      await expect(service.mine(formId, userId)).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.response.findMany).not.toHaveBeenCalled();
    });

    it('returns own answers in question order', async () => {
      prisma.form.findFirst.mockResolvedValue(
        visibleForm({ allowAnonymous: false, showOwnAnswers: true }),
      );
      prisma.response.findMany.mockResolvedValue([
        {
          id: 'r1',
          submittedAt: new Date('2026-12-01T00:00:00Z'),
          answers: [{ questionId: questions[3].id, value: 4 }],
        },
      ]);

      const result = await service.mine(formId, userId);

      expect(prisma.response.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { formId, respondentId: userId },
      }));
      expect(result.items[0].answers).toEqual([
        { questionId: questions[3].id, label: 'Rating', type: QuestionType.RATING, value: 4 },
      ]);
    });

    it('hides results until they are published', async () => {
      prisma.form.findFirst.mockResolvedValue(visibleForm({ allowAnonymous: false }));

      await expect(service.results(formId, userId)).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('shows results only to people who responded on signed-in forms', async () => {
      prisma.form.findFirst.mockResolvedValue(
        visibleForm({ allowAnonymous: false, showResultsToRespondents: true }),
      );
      prisma.response.findFirst.mockResolvedValue(null);

      await expect(service.results(formId)).rejects.toBeInstanceOf(UnauthorizedException);
      await expect(service.results(formId, userId)).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('returns aggregate results without file details', async () => {
      prisma.form.findFirst.mockResolvedValue(
        visibleForm({ allowAnonymous: false, showResultsToRespondents: true }),
      );
      prisma.response.findFirst.mockResolvedValue({ id: 'r1' });
      prisma.response.count.mockResolvedValue(1);
      prisma.answer.findMany.mockResolvedValue([
        { id: 'a1', questionId: questions[3].id, value: 4 },
        { id: 'a2', questionId: questions[4].id, value: [{ name: 'x.pdf', url: 'u', size: 1 }] },
      ]);

      const result = await service.results(formId, userId);

      expect(result.questions[0].stats).toEqual({ average: 4, min: 4, max: 4 });
      expect(result.questions[1].stats).toEqual({});
    });
  });
});
