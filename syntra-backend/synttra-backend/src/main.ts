import { join } from 'path';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import compression from 'compression';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { TimeoutInterceptor } from './common/interceptors/timeout.interceptor';
import { WinstonModule } from 'nest-winston';
import { winstonConfig } from './config/logger.config';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: WinstonModule.createLogger(winstonConfig),
  });

  const configService = app.get(ConfigService);
  const port = configService.get<number>('PORT', 3000);
  const apiPrefix = configService.get<string>('API_PREFIX', 'api/v1');

  // ── Security ──────────────────────────────────────────────────────────────
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'https:'],
      },
    },
    crossOriginEmbedderPolicy: false,
  }));

  app.use(compression());

  app.enableCors({
    origin: configService.get<string>('CORS_ORIGIN', '').split(','),
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept-Language', 'X-Device-ID'],
    credentials: true,
  });

  // ── Serve Static Assets ──────────────────────────────────────────────────
  app.useStaticAssets(join(process.cwd(), 'public'));

  // ── API Prefix & Versioning ───────────────────────────────────────────────
  app.setGlobalPrefix(apiPrefix);
  app.enableVersioning({ type: VersioningType.URI });

  // ── Global Pipes ─────────────────────────────────────────────────────────
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  // ── Global Filters & Interceptors ─────────────────────────────────────────
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(
    new LoggingInterceptor(),
    new TransformInterceptor(),
    new TimeoutInterceptor(),
  );

  // ── Trust Proxy (for load balancers) ─────────────────────────────────────
  app.set('trust proxy', 1);

  // ── Swagger / OpenAPI ────────────────────────────────────────────────────
  if (configService.get<string>('NODE_ENV') !== 'production') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('SYNTTRA API')
      .setDescription(
        `## SYNTTRA – AI-Powered Multimodal Urban Mobility Platform

**Version:** ${configService.get('APP_VERSION', '1.0.0')}

### Overview
SYNTTRA is a comprehensive backend API for an AI-powered multimodal journey planning platform
supporting Metro, Train, Bus, Cab, Auto-Rickshaw, and Walking across Indian cities.

### Authentication
All protected endpoints require a **Bearer JWT token** in the Authorization header:
\`\`\`
Authorization: Bearer <access_token>
\`\`\`

### Rate Limiting
- Unauthenticated: 100 requests/minute per IP
- Authenticated: 1000 requests/minute per user

### Languages
Pass \`Accept-Language: hi\` (or any BCP-47 code) to receive localized responses.

### Supported Transport Modes
\`metro\` | \`local_train\` | \`bus\` | \`cab\` | \`auto_rickshaw\` | \`walking\` | \`cycling\`
      `,
      )
      .setVersion('1.0.0')
      .addBearerAuth(
        { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        'access-token',
      )
      .addServer('http://localhost:3000', 'Local Development')
      .addServer('https://api.synttra.app', 'Production')
      .addTag('auth', 'Authentication & Authorization')
      .addTag('users', 'User Profile & Preferences')
      .addTag('routes', 'Smart Route Planning Engine')
      .addTag('journey', 'Active Journey Management')
      .addTag('transport', 'Real-Time Transport Intelligence')
      .addTag('fares', 'Auto-Rickshaw Fare Calculator')
      .addTag('safety', 'Safety Scoring & Women Safety Mode')
      .addTag('drivers', 'Driver Profiles & Management')
      .addTag('reviews', 'Driver Reviews & Ratings')
      .addTag('eta', 'ETA Prediction Service')
      .addTag('carbon', 'Carbon Footprint Engine')
      .addTag('notifications', 'Push, SMS & Email Notifications')
      .addTag('localization', 'Multi-Language Support')
      .addTag('offline', 'Offline Sync Service')
      .addTag('admin', 'Admin Dashboard APIs')
      .addTag('about', 'Platform Information')
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('docs', app, document, {
      swaggerOptions: {
        persistAuthorization: true,
        displayRequestDuration: true,
        filter: true,
      },
    });
  }

  // ── Graceful Shutdown ─────────────────────────────────────────────────────
  app.enableShutdownHooks();

  await app.listen(port, '0.0.0.0');

  const appUrl = `http://localhost:${port}`;
  console.log(`\n🚀 SYNTTRA Backend running at: ${appUrl}`);
  console.log(`📚 API Docs available at:      ${appUrl}/docs`);
  console.log(`🌍 Environment: ${configService.get('NODE_ENV')}\n`);
}

bootstrap().catch((err) => {
  console.error('❌ Failed to start SYNTTRA Backend:', err);
  process.exit(1);
});
