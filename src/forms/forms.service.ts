import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { Prisma, type FormStatus } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateFormDto } from './dto/create-form.dto';
import { UpdateFormDto } from './dto/update-form.dto';

@Injectable()
export class FormsService {
  constructor(private readonly prisma: PrismaService) {} // Inject PrismaService to interact with the database

  create(dto: CreateFormDto, ownerId: string) {  // Creates a new form in the database with the provided data and owner ID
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
      include: { _count: { select: { responses: true } } },
    });

    return forms.map(({ _count, ...form }) => ({
      ...form,
      responseCount: _count.responses,
    }));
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
        const changedNonDeadlineSetting = Object.keys(mergedSettings).some(
          (key) =>
            key !== 'deadline' &&
            JSON.stringify(existingSettings[key]) !==
              JSON.stringify(mergedSettings[key]),
        );

        if (changedNonDeadlineSetting) {
          throw new BadRequestException(
            'After a form receives responses, only its deadline setting can be changed',
          );
        }

        data.settings = mergedSettings;
      } else {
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

    const updated = await this.prisma.form.update({
      where: { id: form.id },
      data: {
        status: 'PUBLISHED',
        slug: form.slug ?? randomBytes(12).toString('base64url'),
      },
      select: { id: true, slug: true, status: true },
    });

    return this.publishResult(updated.id, updated.slug!);
  }

  private publishResult(id: string, slug: string) {
    return {
      id,
      status: 'PUBLISHED' as const,
      slug,
      sharePath: `/api/v1/forms/share/${slug}`,
    };
  }

  async findPublishedBySlug(slug: string) {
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

    return form;
  }

  private asSettingsObject(value: Prisma.JsonValue): Prisma.InputJsonObject {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return value as Prisma.InputJsonObject;
    }

    return {};
  }
}
