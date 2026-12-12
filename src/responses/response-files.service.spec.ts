import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { v2 as cloudinary, type UploadApiResponse, type UploadStream } from 'cloudinary';
import { createHash } from 'node:crypto';
import { Writable } from 'node:stream';
import { FormStatus, QuestionType } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ResponseFilesService } from './response-files.service';

describe('ResponseFilesService', () => {
  const prisma = {
    form: { findFirst: jest.fn() },
    response: { findFirst: jest.fn() },
  };
  const service = new ResponseFilesService(prisma as unknown as PrismaService);
  const formId = '00000000-0000-4000-8000-000000000001';
  const questionId = '00000000-0000-4000-8000-000000000105';
  const originalEnv = {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET,
  };
  const resumeNameHash = createHash('sha256').update('resume.pdf').digest('hex');
  let uploadStreamSpy: jest.SpyInstance;
  const uploadedChunks: Buffer[] = [];
  const cloudinaryResult = {
    bytes: 16,
    public_id: `${formId}_${questionId}_${'a'.repeat(32)}_16_${resumeNameHash}.pdf`,
    version: 1731812345,
  } as UploadApiResponse;

  beforeAll(() => {
    process.env.CLOUDINARY_CLOUD_NAME = 'test-cloud';
    process.env.CLOUDINARY_API_KEY = 'test-key';
    process.env.CLOUDINARY_API_SECRET = 'test-secret';
  });

  afterAll(() => {
    if (originalEnv.cloudName === undefined) delete process.env.CLOUDINARY_CLOUD_NAME;
    else process.env.CLOUDINARY_CLOUD_NAME = originalEnv.cloudName;
    if (originalEnv.apiKey === undefined) delete process.env.CLOUDINARY_API_KEY;
    else process.env.CLOUDINARY_API_KEY = originalEnv.apiKey;
    if (originalEnv.apiSecret === undefined) delete process.env.CLOUDINARY_API_SECRET;
    else process.env.CLOUDINARY_API_SECRET = originalEnv.apiSecret;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    uploadedChunks.length = 0;
    prisma.form.findFirst.mockResolvedValue({
      status: FormStatus.PUBLISHED,
      settings: { deadline: null, allowAnonymous: true },
      questions: [{
        id: questionId,
        type: QuestionType.FILE_UPLOAD,
        config: { allowedTypes: ['pdf'], maxSizeMb: 1 },
      }],
    });
    uploadStreamSpy = jest.spyOn(cloudinary.uploader, 'upload_stream').mockImplementation(
      ((options, callback) => {
        const stream = new Writable({
          write(chunk, _encoding, done) {
            uploadedChunks.push(Buffer.from(chunk));
            done();
          },
        });
        stream.on('finish', () => callback?.(null, cloudinaryResult));
        return stream as UploadStream;
      }) as typeof cloudinary.uploader.upload_stream,
    );
  });

  afterEach(() => {
    uploadStreamSpy.mockRestore();
  });

  it('uploads the bytes to Cloudinary and returns a file reference for the answer', async () => {
    const bytes = Buffer.from('%PDF-1.7\n1234567');
    const result = await service.upload(formId, questionId, {
      originalname: 'resume.pdf',
      size: bytes.length,
      buffer: bytes,
    });

    expect(result).toEqual({
      name: 'resume.pdf',
      url: cloudinary.url(cloudinaryResult.public_id, {
        resource_type: 'raw',
        type: 'authenticated',
        sign_url: true,
        secure: true,
        version: cloudinaryResult.version,
      }),
      size: cloudinaryResult.bytes,
    });
    expect(Buffer.concat(uploadedChunks)).toEqual(bytes);
    expect(uploadStreamSpy).toHaveBeenCalledWith(expect.objectContaining({
      resource_type: 'raw',
      type: 'authenticated',
      public_id: expect.stringMatching(/\.pdf$/),
      tags: ['pulse-response-file'],
    }), expect.any(Function));
  });

  it('rejects file types that the question does not allow', async () => {
    await expect(service.upload(formId, questionId, {
      originalname: 'script.exe',
      size: 10,
      buffer: Buffer.from('executable'),
    })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.upload(formId, questionId, {
      originalname: 'fake.pdf',
      size: 10,
      buffer: Buffer.from('not a PDF file'),
    })).rejects.toThrow('File contents do not match the file extension');
    expect(uploadStreamSpy).not.toHaveBeenCalled();
  });

  it('checks the uploaded byte count against the question config', async () => {
    const bytes = Buffer.alloc(1024 * 1024 + 1);
    await expect(service.upload(formId, questionId, {
      originalname: 'large.pdf',
      size: bytes.length,
      buffer: bytes,
    })).rejects.toThrow('File must be no larger than 1 MB');
    expect(uploadStreamSpy).not.toHaveBeenCalled();
  });

  it('rejects uploads for closed forms', async () => {
    prisma.form.findFirst.mockResolvedValue({
      status: FormStatus.CLOSED,
      settings: { deadline: null, allowAnonymous: true },
      questions: [],
    });
    await expect(service.upload(formId, questionId, {
      originalname: 'resume.pdf',
      size: 4,
      buffer: Buffer.from('%PDF-1.7'),
    })).rejects.toThrow('This form is closed and no longer accepts responses');
    expect(uploadStreamSpy).not.toHaveBeenCalled();
  });

  it('requires Cloudinary credentials before uploading', async () => {
    delete process.env.CLOUDINARY_API_SECRET;
    await expect(service.upload(formId, questionId, {
      originalname: 'resume.pdf',
      size: 4,
      buffer: Buffer.from('%PDF-1.7'),
    })).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(uploadStreamSpy).not.toHaveBeenCalled();
    process.env.CLOUDINARY_API_SECRET = 'test-secret';
  });
});
