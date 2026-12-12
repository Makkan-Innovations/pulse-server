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
