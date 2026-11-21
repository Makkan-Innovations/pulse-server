import { NestFactory } from '@nestjs/core';
import express from 'express';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { ValidationPipe } from '@nestjs/common';
import { RequestMethod } from '@nestjs/common';


async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const allowedOrigins = (
    process.env.CORS_ORIGINS ??
    'http://localhost:3000,https://pulse-app-sigma-one.vercel.app'
  )
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  app.enableCors({ origin: allowedOrigins });

  app.setGlobalPrefix('api/v1', {
      exclude: [{ path: '/', method: RequestMethod.GET }],
    });

  const uploadDirectory = resolve(process.env.FILE_UPLOAD_DIR || 'uploads');
  await mkdir(uploadDirectory, { recursive: true });
  app.use('/api/v1/uploads', express.static(uploadDirectory, { dotfiles: 'deny' }));

  const config = new DocumentBuilder()
    .setTitle('Pulse API')
    .setDescription(
      [
        'Pulse is Makkan Innovation’s internal forms and feedback platform.',
        '',
        '## Conventions',
        '- All routes are prefixed with `/api/v1`.',
        '- Responses use a standard envelope: `success`, `statusCode`, `message`, and either `data` or `error`.',
        '- Envelope fields are camelCase; resource fields inside `data` are snake_case.',
        '- Roles are lowercase at the API boundary: `admin`, `creator`, `respondent`.',
        '',
        '## Authentication',
        'Call `POST /api/v1/auth/login` with an email and password to receive a JWT.',
        'Send it as `Authorization: Bearer <access_token>` on protected endpoints.',
      ].join('\n'),
    )
    .setVersion('1.0')
    .addServer('/api/v1', 'API v1')
    .addTag('Health', 'Service and database health checks.')
    .addTag('Auth', 'Authentication and current-user endpoints.')
    .addTag('Users', 'Admin-only user management.')
    .addBearerAuth({
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
      description: 'JWT access token returned by POST /api/v1/auth/login.',
    })
    .build();

  const documentFactory = () =>
      SwaggerModule.createDocument(app, config, {
        ignoreGlobalPrefix: true,
      });

  SwaggerModule.setup('api', app, documentFactory, {
    jsonDocumentUrl: 'api-json',
    customSiteTitle: 'Pulse API Docs',
    swaggerOptions: {
      persistAuthorization: true,
      displayRequestDuration: true,
      docExpansion: 'list',
      filter: true,
    },
  });

  app.useGlobalPipes(
  new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }), // this will automatically validate incoming requests and strip out any prperties that are not defined in the DTOs
  );

  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
