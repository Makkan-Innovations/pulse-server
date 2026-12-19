import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isUUID } from 'class-validator';
import { randomBytes } from 'node:crypto';
import {
  Prisma,
  Role,
  type FormStatus,
  UserStatus,
} from '../generated/prisma/client';
import { ResendEmailService } from '../email/resend-email.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  getRespondentVisibility,
  getResponsePolicy,
  SETTINGS_EDITABLE_AFTER_RESPONSES,
  validateResponseSettings,
  validateVisibilitySettings,
} from '../responses/response-policy';
import { CreateFormDto } from './dto/create-form.dto';
import { UpdateFormDto } from './dto/update-form.dto';

type InvitationTiming = 'manual' | 'on_publish';
type InvitationAudience =
  | 'all_active'
  | 'selected';

interface FormInvitationSettings {
  timing: InvitationTiming;
  audience: InvitationAudience;
  respondentIds: string[];
}

export type RespondentBlockReason =
  | 'FORM_CLOSED'
  | 'DEADLINE_PASSED'
  | 'SIGN_IN_REQUIRED'
  | 'ALREADY_RESPONDED';

interface InvitationRecipient {
  id: string;
  name: string;
  email: string;
}

@Injectable()
export class FormsService {
  private readonly logger = new Logger(FormsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly emailService: ResendEmailService,
    private readonly configService: ConfigService,
  ) {}

  async create(dto: CreateFormDto, ownerId: string) {
    validateResponseSettings(dto.settings);
    await this.validateInvitationSettings(dto.settings);

    return this.prisma.form.create({
      data: {
        title: dto.title,
        description: dto.description,
        type: dto.type,
        settings: dto.settings,
        ownerId,
      },
    });
  }

  async findAll(ownerId: string, isAdmin: boolean) { // gets all forms for the given owner ID, or all forms if the user is an admin
    const forms = await this.prisma.form.findMany({
      where: {
        deletedAt: null,
        ...(isAdmin ? {} : { ownerId }),
      },
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { responses: true, questions: true } },
      },
    });

    return forms.map(({ _count, ...form }) => ({
      ...form,
      responseCount: _count.responses,
      questionCount: _count.questions,
    }));
  }

  // Published forms the respondent can open now. Each says whether they can still respond.
  async findAvailableForRespondent(respondentId: string) {
    const forms = await this.prisma.form.findMany({
      where: {
        status: 'PUBLISHED',
        slug: { not: null },
        deletedAt: null,
      },
      include: {
        responses: {
          where: { respondentId },
          select: { id: true },
          take: 1,
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return forms
      .filter((form) => !this.isPastDeadline(form.settings))
      .map(({ responses, ...form }) => {
        const policy = this.tryResponsePolicy(form.settings);
        // Anonymous forms do not track who responded.
        const hasResponded = Boolean(policy?.requiresIdentity) && responses.length > 0;
        return {
          ...form,
          settings: this.publicSettings(form.settings),
          hasResponded,
          canRespond: policy !== null && !(policy.oneResponse && hasResponded),
        };
      });
  }

  // Forms the respondent has submitted, including closed forms and forms past their deadline.
  // Anonymous forms never appear here because they do not record who responded.
  async findCompletedForRespondent(respondentId: string) {
    const forms = await this.prisma.form.findMany({
      where: {
        deletedAt: null,
        status: { not: 'DRAFT' },
        responses: { some: { respondentId } },
      },
      select: {
        id: true,
        title: true,
        description: true,
        type: true,
        status: true,
        slug: true,
        settings: true,
        responses: {
          where: { respondentId },
          select: { submittedAt: true },
          orderBy: { submittedAt: 'desc' },
        },
      },
    });

    return forms
      .flatMap(({ responses, ...form }) => {
        const policy = this.tryResponsePolicy(form.settings);
        if (!policy?.requiresIdentity || responses.length === 0) return [];

        const acceptingResponses =
          form.status === 'PUBLISHED' && !this.isPastDeadline(form.settings);
        return [{
          ...form,
          settings: this.publicSettings(form.settings),
          lastSubmittedAt: responses[0].submittedAt,
          submissionCount: responses.length,
          acceptingResponses,
          canRespondAgain: acceptingResponses && !policy.oneResponse,
        }];
      })
      .sort((a, b) => b.lastSubmittedAt.getTime() - a.lastSubmittedAt.getTime());
  }

  // Lists must not fail because one form has unreadable response settings.
  private tryResponsePolicy(settings: Prisma.JsonValue) {
    try {
      return getResponsePolicy(settings);
    } catch {
      return null;
    }
  }

  // GET /forms/:id: the form plus the same counts as the forms list
  async findDetail(id: string, ownerId: string, isAdmin: boolean) {
    const form = await this.prisma.form.findFirst({
      where: {
        id,
        deletedAt: null,
        ...(isAdmin ? {} : { ownerId }),
      },
      include: {
        _count: { select: { responses: true, questions: true } },
      },
    });

    if (!form) {
      throw new NotFoundException('Form not found');
    }

    const { _count, ...rest } = form;
    return {
      ...rest,
      responseCount: _count.responses,
      questionCount: _count.questions,
    };
  }

  async findOne(id: string, ownerId: string, isAdmin: boolean) { // retrieves a single form by its ID
    const form = await this.prisma.form.findFirst({
      where: {
        id,
        deletedAt: null,
        ...(isAdmin ? {} : { ownerId }),
      },
    });

    if (!form) { // If the form is not found, throw a NotFoundException
      throw new NotFoundException('Form not found');
    }

    return form;
  }

  async update( // updates a form with the given ID and data
    id: string,
    ownerId: string,
    isAdmin: boolean,
    dto: UpdateFormDto,
  ) {
    const form = await this.prisma.form.findFirst({ // Find the form to update
      where: {
        id,
        deletedAt: null,
        ...(isAdmin ? {} : { ownerId }),
      },
      include: { _count: { select: { responses: true } } }, // Include the count of responses to check if the form has any responses
    });

    if (!form) {
      throw new NotFoundException('Form not found');
    }

    const hasResponses = form._count.responses > 0;
    if (
      hasResponses &&
      (dto.description !== undefined || dto.type !== undefined)
    ) {
      throw new BadRequestException(
        'After a form receives responses, only its title and deadline can be changed',
      );
    }

    const data: Prisma.FormUpdateInput = {};
    if (dto.title !== undefined) data.title = dto.title;
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.type !== undefined) data.type = dto.type;

    if (dto.settings !== undefined) {
      if (hasResponses) {
        const existingSettings = this.asSettingsObject(form.settings);
        const mergedSettings = { ...existingSettings, ...dto.settings };
        const changedLockedSetting = Object.keys(mergedSettings).some(
          (key) =>
            !SETTINGS_EDITABLE_AFTER_RESPONSES.includes(key) &&
            JSON.stringify(existingSettings[key]) !==
              JSON.stringify(mergedSettings[key]),
        );

        if (changedLockedSetting) {
          throw new BadRequestException(
            'After a form receives responses, only its deadline and what respondents can see can be changed',
          );
        }

        validateVisibilitySettings(mergedSettings);
        await this.validateInvitationSettings(mergedSettings);
        data.settings = mergedSettings;
      } else {
        validateResponseSettings(dto.settings);
        await this.validateInvitationSettings(dto.settings);
        data.settings = dto.settings;
      }
    }

    return this.prisma.form.update({
      where: { id: form.id },
      data,
    });
  }

  async softDelete(id: string, ownerId: string, isAdmin: boolean) {
    const form = await this.findOne(id, ownerId, isAdmin);

    return this.prisma.form.update({
      where: { id: form.id },
      data: { deletedAt: new Date() },
    });
  }

  // Deleted forms the user can restore, most recently deleted first. Admins see every owner's.
  async findDeleted(ownerId: string, isAdmin: boolean) {
    const forms = await this.prisma.form.findMany({
      where: {
        deletedAt: { not: null },
        ...(isAdmin ? {} : { ownerId }),
      },
      orderBy: { deletedAt: 'desc' },
      include: {
        _count: { select: { responses: true, questions: true } },
      },
    });

    return forms.map(({ _count, ...form }) => ({
      ...form,
      responseCount: _count.responses,
      questionCount: _count.questions,
    }));
  }

  // Undoes a soft delete. Questions and responses were never removed, so they come back as they were.
  // The status is kept: a form that was published is live on its share link again.
  async restore(id: string, ownerId: string, isAdmin: boolean) {
    const form = await this.prisma.form.findFirst({
      where: {
        id,
        deletedAt: { not: null },
        ...(isAdmin ? {} : { ownerId }),
      },
      select: { id: true },
    });

    if (!form) {
      throw new NotFoundException('Deleted form not found');
    }

    const restored = await this.prisma.form.update({
      where: { id: form.id },
      data: { deletedAt: null },
      include: {
        _count: { select: { responses: true, questions: true } },
      },
    });
    this.logger.log(`Form restored formId=${form.id}`);

    const { _count, ...rest } = restored;
    return {
      ...rest,
      responseCount: _count.responses,
      questionCount: _count.questions,
    };
  }

  async changeStatus(
    id: string,
    ownerId: string,
    isAdmin: boolean,
    nextStatus: FormStatus,
  ) {
    const form = await this.findOne(id, ownerId, isAdmin);
    const validTransition =
      (form.status === 'DRAFT' && nextStatus === 'PUBLISHED') ||
      (form.status === 'PUBLISHED' && nextStatus === 'CLOSED') ||
      (form.status === 'CLOSED' && nextStatus === 'PUBLISHED');

    if (!validTransition) {
      throw new BadRequestException(
        `Cannot change form status from ${form.status} to ${nextStatus}`,
      );
    }

    if (form.status === 'CLOSED' && nextStatus === 'PUBLISHED') {
      return this.prisma.form.update({
        where: { id: form.id },
        data: { status: nextStatus },
      });
    }

    if (nextStatus === 'PUBLISHED') {
      return this.publish(id, ownerId, isAdmin);
    }

    return this.prisma.form.update({
      where: { id: form.id },
      data: { status: nextStatus },
    });
  }

  async publish(id: string, ownerId: string, isAdmin: boolean) {
    const form = await this.findOne(id, ownerId, isAdmin);

    if (form.status === 'CLOSED') {
      throw new BadRequestException('A closed form cannot be published');
    }

    if (form.status === 'PUBLISHED' && form.slug) {
      return this.publishResult(form.id, form.slug);
    }

    const invitation = this.readInvitationSettings(form.settings);
    const sendOnPublish = invitation?.timing === 'on_publish';
    if (sendOnPublish) this.getFrontendUrl();

    const updated = await this.prisma.form.update({
      where: { id: form.id },
      data: {
        status: 'PUBLISHED',
        slug: form.slug ?? randomBytes(12).toString('base64url'),
      },
      select: { id: true, slug: true, status: true },
    });

    const result = this.publishResult(updated.id, updated.slug!);
    if (!sendOnPublish || !invitation) return result;

    const delivery = await this.deliverInvitations(
      form.id,
      form.title,
      updated.slug!,
      invitation,
    );
    return { ...result, invitations: { sentCount: delivery.sent } };
  }

  async sendInvitations(id: string, ownerId: string, isAdmin: boolean) {
    const form = await this.findOne(id, ownerId, isAdmin);
    if (form.status !== 'PUBLISHED' || !form.slug) {
      throw new BadRequestException(
        'Invitations can only be sent for a published form',
      );
    }

    const invitation =
      this.readInvitationSettings(form.settings) ??
      ({
        timing: 'manual',
        audience: 'all_active',
        respondentIds: [],
      } satisfies FormInvitationSettings);

    if (invitation.timing !== 'manual') {
      throw new BadRequestException(
        'This form is configured to send invitations automatically when published',
      );
    }

    const delivery = await this.deliverInvitations(
      form.id,
      form.title,
      form.slug,
      invitation,
    );
    return { sentCount: delivery.sent };
  }

  private async deliverInvitations(
    formId: string,
    title: string,
    slug: string,
    settings: FormInvitationSettings,
  ) {
    const recipients = await this.getInvitationRecipients(settings);
    const shareUrl = `${this.getFrontendUrl()}/f/${encodeURIComponent(slug)}`;
    let sent = 0;
    let failed = 0;

    for (let index = 0; index < recipients.length; index += 10) {
      const batch = recipients.slice(index, index + 10);
      const results = await Promise.allSettled(
        batch.map((recipient) =>
          this.emailService.send(
            recipient.email,
            `You're invited: ${title}`,
            `You have been invited to complete "${title}".\n\nOpen the form: ${shareUrl}`,
          ),
        ),
      );

      for (const result of results) {
        if (result.status === 'fulfilled') sent += 1;
        else failed += 1;
      }
    }

    const result = { attempted: recipients.length, sent, failed };
    this.logger.log(
      `Form invitations formId=${formId} attempted=${result.attempted} sent=${result.sent} failed=${result.failed}`,
    );
    return result;
  }

  private async getInvitationRecipients(
    settings: FormInvitationSettings,
  ): Promise<InvitationRecipient[]> {
    const where = {
      role: Role.RESPONDENT,
      status: UserStatus.ACTIVE,
      ...(settings.audience === 'selected'
        ? { id: { in: settings.respondentIds } }
        : {}),
    };
    const recipients = await this.prisma.user.findMany({
      where,
      select: { id: true, name: true, email: true },
      orderBy: { name: 'asc' },
    });

    return recipients;
  }

  private async validateInvitationSettings(
    settings: Prisma.InputJsonObject | undefined,
  ): Promise<void> {
    if (!settings) return;

    const timing = settings.invitation_send_mode ?? 'manual';
    const audience = settings.invitation_recipient_mode ?? 'all_active';
    const respondentIds = settings.invitation_recipient_ids ?? [];

    if (timing !== 'manual' && timing !== 'on_publish') {
      throw new BadRequestException(
        'invitation_send_mode must be manual or on_publish',
      );
    }
    if (audience !== 'all_active' && audience !== 'selected') {
      throw new BadRequestException(
        'invitation_recipient_mode must be all_active or selected',
      );
    }
    if (
      !Array.isArray(respondentIds) ||
      respondentIds.some((id) => typeof id !== 'string' || !isUUID(id))
    ) {
      throw new BadRequestException(
        'invitation_recipient_ids must contain valid respondent UUIDs',
      );
    }
    const ids = respondentIds as string[];
    if (
      audience === 'selected' &&
      (respondentIds.length === 0 ||
        new Set(ids).size !== respondentIds.length)
    ) {
      throw new BadRequestException(
        'Select at least one unique respondent for selected invitations',
      );
    }
    if (audience === 'all_active' && respondentIds.length > 0) {
      throw new BadRequestException(
        'invitation_recipient_ids can only be set when recipient mode is selected',
      );
    }

    if (audience === 'selected') {
      const found = await this.prisma.user.findMany({
        where: {
          id: { in: ids },
          role: Role.RESPONDENT,
          status: UserStatus.ACTIVE,
        },
        select: { id: true },
      });
      if (found.length !== respondentIds.length) {
        throw new BadRequestException(
          'Selected recipients must be active registered respondents',
        );
      }
    }
  }

  private readInvitationSettings(
    settings: Prisma.JsonValue,
  ): FormInvitationSettings | undefined {
    if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
      return undefined;
    }

    const value = settings as Record<string, unknown>;
    const timing = value.invitation_send_mode ?? 'manual';
    const audience = value.invitation_recipient_mode ?? 'all_active';
    const respondentIds = value.invitation_recipient_ids ?? [];
    if (
      (timing !== 'manual' && timing !== 'on_publish') ||
      (audience !== 'all_active' && audience !== 'selected') ||
      !Array.isArray(respondentIds) ||
      respondentIds.some((id) => typeof id !== 'string' || !isUUID(id))
    ) {
      throw new BadRequestException('Invitation settings are invalid');
    }
    if (
      audience === 'selected' &&
      (respondentIds.length === 0 ||
        new Set(respondentIds).size !== respondentIds.length)
    ) {
      throw new BadRequestException('Invitation settings are invalid');
    }
    if (audience === 'all_active' && respondentIds.length > 0) {
      throw new BadRequestException('Invitation settings are invalid');
    }

    return {
      timing: timing as InvitationTiming,
      audience: audience as InvitationAudience,
      respondentIds: respondentIds as string[],
    } as FormInvitationSettings;
  }

  private getFrontendUrl(): string {
    const url = this.configService.get<string>('FRONTEND_URL')?.trim();
    if (!url) {
      throw new ServiceUnavailableException(
        'FRONTEND_URL must be configured to send form invitations',
      );
    }
    return url.replace(/\/+$/, '');
  }

  private publishResult(id: string, slug: string) {
    return {
      id,
      status: 'PUBLISHED' as const,
      slug,
      sharePath: `/api/v1/forms/share/${slug}`,
    };
  }

  async findPublishedBySlug(slug: string, viewerId?: string) {
    const form = await this.prisma.form.findFirst({
      where: { slug, status: 'PUBLISHED', deletedAt: null },
      select: {
        id: true,
        title: true,
        description: true,
        type: true,
        status: true,
        settings: true,
        version: true,
        questions: {
          orderBy: { position: 'asc' },
          select: {
            id: true,
            type: true,
            label: true,
            helpText: true,
            required: true,
            config: true,
            position: true,
          },
        },
      },
    });

    if (!form) {
      throw new NotFoundException('Published form not found');
    }

    return {
      ...form,
      settings: this.publicSettings(form.settings),
      respondentState: await this.buildRespondentState(form, viewerId),
    };
  }

  // Whether the signed-in user can answer this form, without loading its questions
  async getMyStatus(id: string, viewerId: string) {
    const form = await this.prisma.form.findFirst({
      where: { id, deletedAt: null, status: { not: 'DRAFT' } },
      select: { id: true, status: true, settings: true },
    });
    if (!form) throw new NotFoundException('Form not found');

    return { formId: form.id, ...(await this.buildRespondentState(form, viewerId)) };
  }

  private async buildRespondentState(
    form: { id: string; status: FormStatus; settings: Prisma.JsonValue },
    viewerId?: string,
  ) {
    const policy = getResponsePolicy(form.settings);
    const visibility = getRespondentVisibility(form.settings);
    // Anonymous forms never store who responded, so there is nothing to look up for them.
    const hasResponded =
      viewerId && policy.requiresIdentity
        ? (await this.prisma.response.findFirst({
            where: { formId: form.id, respondentId: viewerId },
            select: { id: true },
          })) !== null
        : false;

    let reason: RespondentBlockReason | null = null;
    if (form.status !== 'PUBLISHED') reason = 'FORM_CLOSED';
    else if (this.isPastDeadline(form.settings)) reason = 'DEADLINE_PASSED';
    else if (policy.requiresIdentity && !viewerId) reason = 'SIGN_IN_REQUIRED';
    else if (policy.oneResponse && hasResponded) reason = 'ALREADY_RESPONDED';

    return {
      anonymous: policy.allowAnonymous,
      requiresSignIn: policy.requiresIdentity,
      oneResponsePerPerson: policy.oneResponse,
      isSignedIn: Boolean(viewerId),
      hasResponded,
      canRespond: reason === null,
      reason,
      // Mirrors the checks in GET /forms/:id/responses/mine and /responses/results
      canViewOwnAnswers: visibility.showOwnAnswers && hasResponded,
      canViewResults:
        visibility.showResultsToRespondents &&
        (policy.allowAnonymous || hasResponded),
    };
  }

  // Settings safe to show to respondents: invitation recipients are internal to the form owner
  private publicSettings(settings: Prisma.JsonValue): Prisma.JsonObject {
    const values = this.asSettingsObject(settings) as Prisma.JsonObject;
    return Object.fromEntries(
      Object.entries(values).filter(([key]) => !key.startsWith('invitation_')),
    );
  }

  private isPastDeadline(settings: Prisma.JsonValue): boolean {
    const deadline = this.asSettingsObject(settings).deadline;
    if (deadline === undefined || deadline === null) return false;
    if (typeof deadline !== 'string') return true;
    const deadlineTime = new Date(deadline).getTime();
    return !Number.isFinite(deadlineTime) || deadlineTime <= Date.now();
  }

  private asSettingsObject(value: Prisma.JsonValue): Prisma.InputJsonObject {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return value as Prisma.InputJsonObject;
    }

    return {};
  }
}
