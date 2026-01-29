import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { PrismaService } from './modules/database/prisma.service';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Allow frontend dev server (Next.js) to talk to this API
  app.enableCors({
    origin: ['http://localhost:3000', 'http://localhost:3001'],
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    allowedHeaders: 'Content-Type, Authorization',
  });

  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  // Swagger config
  const config = new DocumentBuilder()
    .setTitle('Chat Realtime API')
    .setDescription('API documentation')
    .setVersion('1.0')
    .addBearerAuth() // nếu bạn dùng JWT
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api', app, document); // http://localhost:3000/api

  const prisma = app.get(PrismaService);
  prisma.enableShutdownHooks(app);

  await app.listen(3000);
}
bootstrap();