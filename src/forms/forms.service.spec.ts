import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FormStatus, FormType } from '../generated/prisma/client';
import { ResendEmailService } from '../email/resend-email.service';
import { PrismaService } from '../prisma/prisma.service';
import { FormsService } from './forms.service';

describe('FormsService after responses exist', () => {
  const prisma = {
    form: {
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    user: { findMany: jest.fn() },
  };
  const service = new FormsService(
    prisma as unknown as PrismaService,
    { send: jest.fn() } as unknown as ResendEmailService,
    {
      get: jest.fn().mockReturnValue('https://pulse-app-sigma-one.vercel.app'),
    } as unknown as ConfigService,
  );
  const formId = '00000000-0000-4000-8000-000000000101';
  const ownerId = '00000000-0000-4000-8000-000000000102';

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.form.findFirst.mockResolvedValue({
      id: formId,
      ownerId,
      status: FormStatus.PUBLISHED,
      type: FormType.FEEDBACK,
      settings: { deadline: null, anonymous: true },
      _count: { responses: 1 },
    });
  });

  it('allows title and deadline changes', async () => {
    const updated = { id: formId };
    prisma.form.update.mockResolvedValue(updated);

    await expect(service.update(formId, ownerId, false, {
      title: 'Updated title',
      settings: { deadline: '2026-12-31T23:59:59.000Z' },
    })).resolves.toBe(updated);

    expect(prisma.form.update).toHaveBeenCalledWith(expect.objectContaining({
      data: {
        title: 'Updated title',
        settings: { deadline: '2026-12-31T23:59:59.000Z', anonymous: true },
      },
    }));
  });

  it('rejects other settings after the first response', async () => {
    await expect(service.update(formId, ownerId, false, {
      settings: { anonymous: false },
    })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.form.update).not.toHaveBeenCalled();
  });

  it('allows reopening a closed form', async () => {
    prisma.form.findFirst.mockResolvedValue({
      id: formId,
      status: FormStatus.CLOSED,
      slug: 'existing-share-slug',
    });
    prisma.form.update.mockResolvedValue({ id: formId, status: FormStatus.PUBLISHED });

    await service.changeStatus(formId, ownerId, false, FormStatus.PUBLISHED);

    expect(prisma.form.update).toHaveBeenCalledWith({
      where: { id: formId },
      data: { status: FormStatus.PUBLISHED },
    });
  });

  it('allows closing a published form after responses exist', async () => {
    prisma.form.findFirst.mockResolvedValue({
      id: formId,
      status: FormStatus.PUBLISHED,
      _count: { responses: 1 },
    });
    prisma.form.update.mockResolvedValue({ id: formId, status: FormStatus.CLOSED });

    await service.changeStatus(formId, ownerId, false, FormStatus.CLOSED);

    expect(prisma.form.update).toHaveBeenCalledWith({
      where: { id: formId },
      data: { status: FormStatus.CLOSED },
    });
  });
});

describe('FormsService share link respondent state', () => {
  const prisma = {
    form: { findFirst: jest.fn(), create: jest.fn() },
    response: { findFirst: jest.fn() },
    user: { findMany: jest.fn() },
  };
  const service = new FormsService(
    prisma as unknown as PrismaService,
    { send: jest.fn() } as unknown as ResendEmailService,
    { get: jest.fn() } as unknown as ConfigService,
  );
  const formId = '00000000-0000-4000-8000-000000000101';
  const viewerId = '00000000-0000-4000-8000-000000000301';
  const sharedForm = (settings: Record<string, unknown>) => ({
    id: formId,
    title: 'Pulse check',
    status: FormStatus.PUBLISHED,
    settings,
    questions: [],
  });

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.response.findFirst.mockResolvedValue(null);
  });

  it('blocks a signed-in respondent who already answered a one-response form', async () => {
    prisma.form.findFirst.mockResolvedValue(sharedForm({ oneResponse: true }));
    prisma.response.findFirst.mockResolvedValue({ id: 'existing' });

    const form = await service.findPublishedBySlug('slug', viewerId);

    expect(form.respondentState).toMatchObject({
      hasResponded: true,
      canRespond: false,
      reason: 'ALREADY_RESPONDED',
    });
  });

  it('asks for sign-in on forms that are not anonymous', async () => {
    prisma.form.findFirst.mockResolvedValue(sharedForm({ oneResponse: true }));

    const form = await service.findPublishedBySlug('slug');

    expect(form.respondentState).toMatchObject({
      requiresSignIn: true,
      canRespond: false,
      reason: 'SIGN_IN_REQUIRED',
    });
    expect(prisma.response.findFirst).not.toHaveBeenCalled();
  });

  it('lets anyone answer anonymous forms without looking up identity', async () => {
    prisma.form.findFirst.mockResolvedValue(sharedForm({ allowAnonymous: true }));

    const form = await service.findPublishedBySlug('slug', viewerId);

    expect(form.respondentState).toMatchObject({
      anonymous: true,
      requiresSignIn: false,
      hasResponded: false,
      canRespond: true,
      reason: null,
    });
    expect(prisma.response.findFirst).not.toHaveBeenCalled();
  });

  it('reports a passed deadline', async () => {
    prisma.form.findFirst.mockResolvedValue(
      sharedForm({ allowAnonymous: true, deadline: '2020-01-01T00:00:00.000Z' }),
    );

    const form = await service.findPublishedBySlug('slug');

    expect(form.respondentState).toMatchObject({
      canRespond: false,
      reason: 'DEADLINE_PASSED',
    });
  });

  it('does not expose invitation recipients publicly', async () => {
    prisma.form.findFirst.mockResolvedValue(sharedForm({
      allowAnonymous: true,
      thankYouMessage: 'Thanks!',
      invitation_send_mode: 'manual',
      invitation_recipient_mode: 'selected',
      invitation_recipient_ids: [viewerId],
    }));

    const form = await service.findPublishedBySlug('slug');

    expect(form.settings).toEqual({ allowAnonymous: true, thankYouMessage: 'Thanks!' });
  });

  it('rejects creating an anonymous form limited to one response', async () => {
    await expect(service.create({
      title: 'Pulse check',
      type: FormType.FEEDBACK,
      settings: { allowAnonymous: true, oneResponse: true },
    }, viewerId)).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.form.create).not.toHaveBeenCalled();
  });
});

describe('FormsService respondent dashboard', () => {
  const prisma = {
    form: { findMany: jest.fn() },
    user: { findMany: jest.fn() },
  };
  const service = new FormsService(
    prisma as unknown as PrismaService,
    { send: jest.fn() } as unknown as ResendEmailService,
    { get: jest.fn() } as unknown as ConfigService,
  );
  const respondentId = '00000000-0000-4000-8000-000000000301';

  beforeEach(() => jest.clearAllMocks());

  it('marks answered one-response forms as not respondable and hides invitation settings', async () => {
    prisma.form.findMany.mockResolvedValue([
      {
        id: 'one-response',
        settings: { oneResponse: true, invitation_recipient_ids: [respondentId] },
        responses: [{ id: 'r1' }],
      },
      { id: 'multi', settings: {}, responses: [{ id: 'r2' }] },
      { id: 'anonymous', settings: { allowAnonymous: true }, responses: [{ id: 'legacy' }] },
      { id: 'expired', settings: { deadline: '2020-01-01T00:00:00.000Z' }, responses: [] },
    ]);

    const forms = await service.findAvailableForRespondent(respondentId);

    expect(forms.map((form) => form.id)).toEqual(['one-response', 'multi', 'anonymous']);
    expect(forms[0]).toMatchObject({
      hasResponded: true,
      canRespond: false,
      settings: { oneResponse: true },
    });
    expect(forms[0].settings).not.toHaveProperty('invitation_recipient_ids');
    expect(forms[1]).toMatchObject({ hasResponded: true, canRespond: true });
    expect(forms[2]).toMatchObject({ hasResponded: false, canRespond: true });
  });

  it('lists completed forms, including closed ones, newest submission first', async () => {
    prisma.form.findMany.mockResolvedValue([
      {
        id: 'closed',
        status: FormStatus.CLOSED,
        settings: { oneResponse: true },
        responses: [{ submittedAt: new Date('2026-11-01T00:00:00Z') }],
      },
      {
        id: 'open-multi',
        status: FormStatus.PUBLISHED,
        settings: {},
        responses: [
          { submittedAt: new Date('2026-12-02T00:00:00Z') },
          { submittedAt: new Date('2026-12-01T00:00:00Z') },
        ],
      },
      {
        id: 'anonymous',
        status: FormStatus.PUBLISHED,
        settings: { allowAnonymous: true },
        responses: [{ submittedAt: new Date('2026-12-03T00:00:00Z') }],
      },
    ]);

    const forms = await service.findCompletedForRespondent(respondentId);

    expect(prisma.form.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        deletedAt: null,
        status: { not: 'DRAFT' },
        responses: { some: { respondentId } },
      },
    }));
    expect(forms.map((form) => form.id)).toEqual(['open-multi', 'closed']);
    expect(forms[0]).toMatchObject({
      submissionCount: 2,
      lastSubmittedAt: new Date('2026-12-02T00:00:00Z'),
      acceptingResponses: true,
      canRespondAgain: true,
    });
    expect(forms[1]).toMatchObject({
      submissionCount: 1,
      acceptingResponses: false,
      canRespondAgain: false,
    });
  });
});

describe('FormsService respondent visibility and status', () => {
  const prisma = {
    form: { findFirst: jest.fn(), update: jest.fn() },
    response: { findFirst: jest.fn() },
    user: { findMany: jest.fn() },
  };
  const service = new FormsService(
    prisma as unknown as PrismaService,
    { send: jest.fn() } as unknown as ResendEmailService,
    { get: jest.fn() } as unknown as ConfigService,
  );
  const formId = '00000000-0000-4000-8000-000000000101';
  const userId = '00000000-0000-4000-8000-000000000301';

  beforeEach(() => jest.clearAllMocks());

  it('lets owners publish results after responses exist', async () => {
    prisma.form.findFirst.mockResolvedValue({
      id: formId,
      settings: { oneResponse: true },
      _count: { responses: 3 },
    });
    prisma.form.update.mockResolvedValue({ id: formId });

    await service.update(formId, userId, false, {
      settings: { showResultsToRespondents: true, showOwnAnswers: true },
    });

    expect(prisma.form.update).toHaveBeenCalledWith(expect.objectContaining({
      data: {
        settings: { oneResponse: true, showResultsToRespondents: true, showOwnAnswers: true },
      },
    }));
  });

  it('rejects non-boolean visibility settings', async () => {
    prisma.form.findFirst.mockResolvedValue({ id: formId, settings: {}, _count: { responses: 1 } });

    await expect(service.update(formId, userId, false, {
      settings: { showOwnAnswers: 'yes' },
    })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('reports a closed form and what the respondent may view', async () => {
    prisma.form.findFirst.mockResolvedValue({
      id: formId,
      status: FormStatus.CLOSED,
      settings: { oneResponse: true, showOwnAnswers: true },
    });
    prisma.response.findFirst.mockResolvedValue({ id: 'r1' });

    await expect(service.getMyStatus(formId, userId)).resolves.toMatchObject({
      formId,
      hasResponded: true,
      canRespond: false,
      reason: 'FORM_CLOSED',
      canViewOwnAnswers: true,
      canViewResults: false,
    });
  });
});

describe('FormsService form detail', () => {
  const prisma = { form: { findFirst: jest.fn() }, user: { findMany: jest.fn() } };
  const service = new FormsService(
    prisma as unknown as PrismaService,
    { send: jest.fn() } as unknown as ResendEmailService,
    { get: jest.fn() } as unknown as ConfigService,
  );
  const formId = '00000000-0000-4000-8000-000000000101';
  const ownerId = '00000000-0000-4000-8000-000000000102';

  it('returns response and question counts', async () => {
    prisma.form.findFirst.mockResolvedValue({
      id: formId,
      title: 'Pulse check',
      _count: { responses: 7, questions: 3 },
    });

    await expect(service.findDetail(formId, ownerId, false)).resolves.toEqual({
      id: formId,
      title: 'Pulse check',
      responseCount: 7,
      questionCount: 3,
    });
    expect(prisma.form.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: formId, deletedAt: null, ownerId },
    }));
  });

  it('returns not found for another creator\'s form', async () => {
    prisma.form.findFirst.mockResolvedValue(null);

    await expect(service.findDetail(formId, ownerId, false))
      .rejects.toThrow('Form not found');
  });
});

describe('FormsService deleted forms', () => {
  const prisma = {
    form: { findMany: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
    user: { findMany: jest.fn() },
  };
  const service = new FormsService(
    prisma as unknown as PrismaService,
    { send: jest.fn() } as unknown as ResendEmailService,
    { get: jest.fn() } as unknown as ConfigService,
  );
  const formId = '00000000-0000-4000-8000-000000000101';
  const ownerId = '00000000-0000-4000-8000-000000000102';

  beforeEach(() => jest.clearAllMocks());

  it('lists only the creator\'s deleted forms, newest deletion first', async () => {
    prisma.form.findMany.mockResolvedValue([
      { id: formId, deletedAt: new Date(), _count: { responses: 4, questions: 2 } },
    ]);

    const forms = await service.findDeleted(ownerId, false);

    expect(prisma.form.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { deletedAt: { not: null }, ownerId },
      orderBy: { deletedAt: 'desc' },
    }));
    expect(forms[0]).toMatchObject({ id: formId, responseCount: 4, questionCount: 2 });
    expect(forms[0]).not.toHaveProperty('_count');
  });

  it('lists every owner\'s deleted forms for admins', async () => {
    prisma.form.findMany.mockResolvedValue([]);

    await service.findDeleted(ownerId, true);

    expect(prisma.form.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { deletedAt: { not: null } },
    }));
  });

  it('restores a deleted form by clearing deletedAt', async () => {
    prisma.form.findFirst.mockResolvedValue({ id: formId });
    prisma.form.update.mockResolvedValue({
      id: formId,
      status: FormStatus.PUBLISHED,
      deletedAt: null,
      _count: { responses: 4, questions: 2 },
    });

    const restored = await service.restore(formId, ownerId, false);

    expect(prisma.form.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: formId, deletedAt: { not: null }, ownerId },
    }));
    expect(prisma.form.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: formId },
      data: { deletedAt: null },
    }));
    expect(restored).toMatchObject({
      status: FormStatus.PUBLISHED,
      deletedAt: null,
      responseCount: 4,
      questionCount: 2,
    });
  });

  it('returns not found for forms that are not deleted or belong to someone else', async () => {
    prisma.form.findFirst.mockResolvedValue(null);

    await expect(service.restore(formId, ownerId, false))
      .rejects.toThrow('Deleted form not found');
    expect(prisma.form.update).not.toHaveBeenCalled();
  });
});
