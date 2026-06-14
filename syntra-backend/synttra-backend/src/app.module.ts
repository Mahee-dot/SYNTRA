import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerModule } from '@nestjs/throttler';
import { CacheModule } from '@nestjs/cache-manager';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { BullModule } from '@nestjs/bull';
import * as redisStore from 'cache-manager-redis-yet';

import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { RoutesModule } from './modules/routes/routes.module';
import { JourneyModule } from './modules/journey/journey.module';
import { TransportModule } from './modules/transport/transport.module';
import { FaresModule } from './modules/fares/fares.module';
import { SafetyModule } from './modules/safety/safety.module';
import { DriversModule } from './modules/drivers/drivers.module';
import { ReviewsModule } from './modules/reviews/reviews.module';
import { EtaModule } from './modules/eta/eta.module';
import { CarbonModule } from './modules/carbon/carbon.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { LocalizationModule } from './modules/localization/localization.module';
import { OfflineModule } from './modules/offline/offline.module';
import { AdminModule } from './modules/admin/admin.module';
import { AboutModule } from './modules/about/about.module';
import { HealthModule } from './modules/health/health.module';
import { AiModule } from './ai/ai.module';
import { databaseConfig } from './config/database.config';
import { appConfig } from './config/app.config';
import { jwtConfig } from './config/jwt.config';

@Module({
  imports: [
    // ── Configuration ───────────────────────────────────────────────────────
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
      load: [appConfig, databaseConfig, jwtConfig],
    }),

    // ── Database ─────────────────────────────────────────────────────────────
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.get('DB_HOST'),
        port: configService.get<number>('DB_PORT'),
        username: configService.get('DB_USERNAME'),
        password: configService.get('DB_PASSWORD'),
        database: configService.get('DB_NAME'),
        entities: [__dirname + '/**/*.entity{.ts,.js}'],
        migrations: [__dirname + '/database/migrations/*{.ts,.js}'],
        migrationsRun: configService.get<boolean>('DB_MIGRATIONS_RUN', true),
        synchronize: configService.get<boolean>('DB_SYNCHRONIZE', false),
        logging: configService.get<boolean>('DB_LOGGING', false),
        ssl: configService.get<boolean>('DB_SSL', false)
          ? { rejectUnauthorized: false }
          : false,
        extra: {
          max: configService.get<number>('DB_POOL_MAX', 20),
          min: configService.get<number>('DB_POOL_MIN', 2),
          idleTimeoutMillis: 30000,
          connectionTimeoutMillis: 2000,
        },
      }),
    }),

    // ── Redis Cache ───────────────────────────────────────────────────────────
    CacheModule.registerAsync({
      isGlobal: true,
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: async (configService: ConfigService) => ({
        store: redisStore.redisStore,
        socket: {
          host: configService.get('REDIS_HOST', 'localhost'),
          port: configService.get<number>('REDIS_PORT', 6379),
        },
        password: configService.get('REDIS_PASSWORD') || undefined,
        database: configService.get<number>('REDIS_DB', 0),
        keyPrefix: configService.get('REDIS_KEY_PREFIX', 'synttra:'),
        ttl: configService.get<number>('REDIS_TTL_ROUTE_CACHE', 1800),
      }),
    }),

    // ── Bull Queue ────────────────────────────────────────────────────────────
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        redis: {
          host: configService.get('REDIS_HOST', 'localhost'),
          port: configService.get<number>('REDIS_PORT', 6379),
          password: configService.get('REDIS_PASSWORD') || undefined,
        },
      }),
    }),

    // ── Rate Limiting ─────────────────────────────────────────────────────────
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        throttlers: [
          {
            name: 'short',
            ttl: 1000,
            limit: 10,
          },
          {
            name: 'medium',
            ttl: 60000,
            limit: configService.get<number>('API_RATE_LIMIT_MAX', 1000),
          },
        ],
      }),
    }),

    // ── Scheduling & Events ───────────────────────────────────────────────────
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot({ wildcard: true, delimiter: '.' }),

    // ── Feature Modules ───────────────────────────────────────────────────────
    AuthModule,
    UsersModule,
    RoutesModule,
    JourneyModule,
    TransportModule,
    FaresModule,
    SafetyModule,
    DriversModule,
    ReviewsModule,
    EtaModule,
    CarbonModule,
    NotificationsModule,
    LocalizationModule,
    OfflineModule,
    AdminModule,
    AboutModule,
    HealthModule,
    AiModule,
  ],
})
export class AppModule {}
