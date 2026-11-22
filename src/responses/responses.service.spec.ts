import { BadRequestException, NotFoundException } from '@nestjs/common';
import { FormStatus, QuestionType } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ResponsesService } from './responses.service';

describe('ResponsesService', () => {
  const prisma = {
    form: { findFirst: jest.fn() },
    response: { create: jest.fn() },
  };
  const service = new ResponsesService(prisma as unknown as PrismaService);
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

  const validAnswers = [
    { questionId: questionIds.shortText, value: 'Ava' },
    { questionId: questionIds.longText, value: 'Looks good' },
    { questionId: questionIds.multipleChoice, value: ['Email', 'Social'] },
    { questionId: questionIds.rating, value: 5 },
    {
      questionId: questionIds.fileUpload,
      value: [{ name: 'report.pdf', url: 'https://files.example/report.pdf', size: 512 }],
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.form.findFirst.mockResolvedValue({
      id: formId,
      status: FormStatus.PUBLISHED,
      version: 3,
      settings: { deadline: null },
      questions,
    });
    prisma.response.create.mockResolvedValue({
      id: '00000000-0000-4000-8000-000000000201',
      answers: [],
    });
  });

  it('validates and stores answers for all five question types', async () => {
    await service.submit(formId, { answers: validAnswers });

    expect(prisma.response.create).toHaveBeenCalledWith({
      data: {
        formId,
        formVersion: 3,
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
        value: [{ name: 'script.exe', url: 'https://files.example/script.exe', size: 10 }],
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
      settings: { deadline: null },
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
      settings: { deadline: null },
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
      settings: { deadline: '2000-01-01T00:00:00.000Z' },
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
      settings: { deadline: new Date(Date.now() + 60_000).toISOString() },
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
});
