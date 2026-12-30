import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { validationError } from './common/errors.js';
import { config } from './config.js';

const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
app.set('trust proxy', config.trustProxy);
app.use(helmet({ contentSecurityPolicy: config.production, crossOriginResourcePolicy: { policy: 'same-site' } }));
app.use(cookieParser());
// PostgreSQL не зберігає нульовий байт. У звичайних запитах його не буває, а в атаках трапляється.
app.use((req: Request, res: Response, next: NextFunction) => (/%00/i.test(req.url) ? void res.status(400).json({ code: 'validation' }) : next()));
app.useBodyParser('json', { limit: '300kb', reviver: (_: string, value: unknown) => (typeof value === 'string' ? value.replaceAll('\0', '') : value) });
app.useStaticAssets(config.uploadDir, { prefix: '/uploads', immutable: true, maxAge: '365d', index: false });
app.setGlobalPrefix('api');
app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, exceptionFactory: validationError }));
app.enableShutdownHooks();

if (!config.production) {
  const document = SwaggerModule.createDocument(app, new DocumentBuilder().setTitle('Bright City API').setVersion('0.1').build());
  SwaggerModule.setup('docs', app, document);
}

await app.listen(config.port);
console.log(`API: http://localhost:${config.port}/api${config.production ? '' : `, документація: http://localhost:${config.port}/docs`}`);
