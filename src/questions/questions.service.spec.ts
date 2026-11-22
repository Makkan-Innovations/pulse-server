import { BadRequestException } from '@nestjs/common';
import { Role, QuestionType } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { QuestionsService } from './questions.service';

describe('QuestionsService response lock', () => {
  const prisma = {
    form: { findFirst: jest.fn() },
    question: {
      aggregate: jest.fn(),
      create: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    $transaction: jest.fn(),
  };
  const service = new QuestionsService(prisma as unknown as PrismaService);
  const formId = '00000000-0000-4000-8000-000000000101';
  const questionId = '00000000-0000-4000-8000-000000000102';
  const userId = '00000000-0000-4000-8000-000000000103';
  const message = 'Questions cannot be changed after the first response has been submitted.';

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.form.findFirst.mockResolvedValue({
      id: formId,
      _count: { responses: 1 },
    });
  });

  it.each([
    ['create', () => service.create(formId, userId, Role.CREATOR, {
      type: QuestionType.SHORT_TEXT,
      label: 'Name',
    })],
    ['edit', () => service.update(formId, questionId, userId, Role.CREATOR, { label: 'Updated' })],
    ['delete', () => service.remove(formId, questionId, userId, Role.CREATOR)],
    ['reorder', () => service.reorder(formId, userId, Role.CREATOR, { questionIds: [questionId] })],
  ])('blocks %s after the first form response', async (_operation, mutate) => {
    await expect(mutate()).rejects.toMatchObject({
      message,
      status: 400,
    });
    expect(prisma.question.create).not.toHaveBeenCalled();
    expect(prisma.question.update).not.toHaveBeenCalled();
    expect(prisma.question.delete).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('allows a question change while the form has no responses', async () => {
    prisma.form.findFirst.mockResolvedValue({ id: formId, _count: { responses: 0 } });
    prisma.question.aggregate.mockResolvedValue({ _max: { position: null } });
    prisma.question.create.mockResolvedValue({ id: questionId });

    await expect(service.create(formId, userId, Role.CREATOR, {
      type: QuestionType.SHORT_TEXT,
      label: 'Name',
    })).resolves.toEqual({ id: questionId });
    expect(prisma.question.create).toHaveBeenCalled();
  });
});
