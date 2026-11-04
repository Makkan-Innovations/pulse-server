import { BadRequestException, Injectable, NotFoundException, } from '@nestjs/common';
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

  findAll(ownerId: string, isAdmin: boolean) { // gets all forms for the given owner ID, or all forms if the user is an admin
    return this.prisma.form.findMany({
      where: {
        deletedAt: null,
        ...(isAdmin ? {} : { ownerId }),
      },
      orderBy: { createdAt: 'desc' },
    });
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
      (form.status === 'PUBLISHED' && nextStatus === 'CLOSED');

    if (!validTransition) {
      throw new BadRequestException(
        `Cannot change form status from ${form.status} to ${nextStatus}`,
      );
    }

    return this.prisma.form.update({
      where: { id: form.id },
      data: { status: nextStatus },
    });
  }

  private asSettingsObject(value: Prisma.JsonValue): Prisma.InputJsonObject {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return value as Prisma.InputJsonObject;
    }

    return {};
  }
}
