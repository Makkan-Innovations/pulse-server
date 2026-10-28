import { NestFactory } from '@nestjs/core';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { ValidationPipe } from '@nestjs/common';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  const config = new DocumentBuilder()
    .setTitle('Pulse API')
    .setDescription('Makkan Engineering Backend ')
    .setVersion('1.0')
    .build();
  const documentFactory = () => SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api', app, documentFactory, {
  jsonDocumentUrl: 'swagger/json',
  });

  app.useGlobalPipes(
  new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }), // this will automatically validate incoming requests and strip out any prperties that are not defined in the DTOs
  );

  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
