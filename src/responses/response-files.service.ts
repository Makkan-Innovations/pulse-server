import { BadGatewayException, BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException, UnauthorizedException, } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import { Readable } from 'node:stream';
import { v2 as cloudinary, type UploadApiOptions, type UploadApiResponse } from 'cloudinary';
import { FormStatus, QuestionType, type Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { getResponsePolicy } from './response-policy';

export type IncomingFile = {
  originalname: string;
  size: number;
  buffer: Buffer;
};

@Injectable()
export class ResponseFilesService {
  constructor(private readonly prisma: PrismaService) {}

  // Upload a file for a specific form and question, validating the form, question, and file properties
  async upload(formId: string, questionId: string, file: IncomingFile, userId?: string) {
    if (!file) {
      throw new BadRequestException('Upload one file using the "file" field');
    }

    // Validate form and question existence, status, and settings
    const form = await this.prisma.form.findFirst({
      where: { id: formId, deletedAt: null },
      select: {
        status: true,
        settings: true,
        questions: {
          where: { id: questionId },
          select: { id: true, type: true, config: true },
        },
      },
    });
    if (!form) throw new NotFoundException('Form not found');
    if (form.status === FormStatus.CLOSED) {
      throw new BadRequestException('This form is closed and no longer accepts responses');
    }
    if (form.status !== FormStatus.PUBLISHED) {
      throw new BadRequestException('Files can only be uploaded to published forms');
    }
    // Validate user identity and response submission policy based on form settings
    const policy = getResponsePolicy(form.settings);
    if (policy.requiresIdentity && !userId) {
      throw new UnauthorizedException(
        'Sign in is required to upload a file for this form',
      );
    } // Checking if the user has already submitted a response if one response per user is enforced
    if (policy.oneResponse && userId) {
      const existingResponse = await this.prisma.response.findFirst({
        where: { formId, respondentId: userId },
        select: { id: true },
      });
      if (existingResponse) {
        throw new ConflictException('You have already submitted a response to this form');
      }
    }

    const deadline = this.getDeadline(form.settings);
    if (deadline && deadline.getTime() <= Date.now()) {
      throw new BadRequestException('The deadline for this form has passed');
    }

    const question = form.questions[0];
    if (!question) throw new NotFoundException('Question not found');
    if (question.type !== QuestionType.FILE_UPLOAD) {
      throw new BadRequestException('Files can only be uploaded for file upload questions');
    }

    const config = this.asConfig(question.config);
    const allowedTypes = Array.isArray(config.allowedTypes)
      ? config.allowedTypes.filter((type): type is string => typeof type === 'string')
      : [];
    const maxSizeMb = typeof config.maxSizeMb === 'number' ? config.maxSizeMb : 5;
    const safeName = file.originalname.replace(/\\/g, '/').split('/').pop() || '';
    const extension = extname(safeName).slice(1).toLowerCase();
    const normalizedAllowedTypes = allowedTypes.map((type) =>
      this.normalizeExtension(type.toLowerCase().replace(/^\./, '')),
    );

    if (!extension || !normalizedAllowedTypes.includes(this.normalizeExtension(extension))) {
      throw new BadRequestException(
        `File type must be one of: ${allowedTypes.join(', ')}`,
      );
    }
    const actualSize = file.buffer.length;
    if (actualSize === 0) {
      throw new BadRequestException('The uploaded file is empty');
    }
    if (actualSize > maxSizeMb * 1024 * 1024) {
      throw new BadRequestException(`File must be no larger than ${maxSizeMb} MB`);
    } // Validate that the file contents match the extension using the file-type library
    const { fileTypeFromBuffer } = await import('file-type');
    const detectedType = await fileTypeFromBuffer(file.buffer);
    const detectedExtension = detectedType?.ext.toLowerCase();
    const extensionMatches =
      this.normalizeExtension(extension) ===
      this.normalizeExtension(detectedExtension ?? '') ||
      (extension === 'doc' &&
        detectedExtension === 'cfb' &&
        file.buffer.includes(Buffer.from('WordDocument', 'utf16le')));
    const textFileMatches =
      !detectedType &&
      ['txt', 'csv'].includes(extension) &&
      this.isUtf8Text(file.buffer);
    if (!extensionMatches && !textFileMatches) {
      throw new BadRequestException(
        'File contents do not match the file extension',
      );
    }

    // Upload the file to Cloudinary
    this.configureCloudinary();
    const fileNameHash = createHash('sha256').update(safeName).digest('hex');
    const publicId = `${formId}_${questionId}_${randomUUID().replace(/-/g, '')}_${actualSize}_${fileNameHash}.${extension}`;
    let uploaded: UploadApiResponse;
    try {
      uploaded = await this.uploadToCloudinary(file.buffer, {
        resource_type: 'raw',
        type: 'authenticated', // Use authenticated type for secure access
        public_id: publicId,
        tags: ['pulse-response-file'],
      });
    } catch {
      throw new BadGatewayException('Cloudinary could not store the uploaded file');
    }

    return {
      name: safeName,
      url: cloudinary.url(uploaded.public_id, {
        resource_type: 'raw',
        type: 'authenticated',
        sign_url: true,
        secure: true,
        version: uploaded.version,
      }),
      size: actualSize,
    };
  }
  // Configure Cloudinary with environment variables
  private configureCloudinary() {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    if (!cloudName || !apiKey || !apiSecret) {
      throw new ServiceUnavailableException('Cloudinary file storage is not configured');
    }
    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    });
  }
  // Upload a file buffer to Cloudinary and return the upload response
  private uploadToCloudinary(
    buffer: Buffer,
    options: UploadApiOptions,
  ): Promise<UploadApiResponse> {
    return new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(options, (error, result) => {
        if (error) return reject(error);
        if (!result) return reject(new Error('Cloudinary returned no upload result'));
        resolve(result);
      });
      Readable.from([buffer]).pipe(uploadStream);
    });
  }
  // Extract the deadline from the form settings, if present and valid
  private getDeadline(settings: Prisma.JsonValue): Date | undefined {
    if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
      return undefined;
    }

    const deadline = (settings as Record<string, Prisma.JsonValue>).deadline;
    if (deadline === undefined || deadline === null) return undefined;
    if (typeof deadline !== 'string' || Number.isNaN(Date.parse(deadline))) {
      throw new BadRequestException('The form has an invalid deadline setting');
    }
    return new Date(deadline);
  }

  private asConfig(value: Prisma.JsonValue): Record<string, unknown> {
    return value && typeof value === 'object' && !Array.isArray(value)
      ? value as Record<string, unknown>
      : {};
  }
  // Normalize file extensions for comparison, treating 'jpeg' as 'jpg'
  private normalizeExtension(extension: string): string {
    return extension === 'jpeg' ? 'jpg' : extension;
  }
  // Check if a buffer contains valid UTF-8 text, returning false for binary data
  private isUtf8Text(buffer: Buffer): boolean {
    if (buffer.includes(0)) return false;
    try {
      new TextDecoder('utf-8', { fatal: true }).decode(buffer);
      return true;
    } catch {
      return false;
    }
  }
}
