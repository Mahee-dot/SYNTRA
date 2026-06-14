import { Injectable } from '@nestjs/common';
import {
  Controller, Post, Get, Body, UseGuards, Query,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject } from '@nestjs/common';
import { Cache } from 'cache-manager';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators';
import { JwtPayload } from '../../common/interfaces';
import { IsArray, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Module } from '@nestjs/common';

class SyncRequestDto {
  @ApiProperty({ description: 'ISO timestamp of last sync' }) lastSyncAt: string;
  @ApiProperty({ type: [String] }) @IsArray() cachedRouteIds: string[];
  @ApiProperty({ type: [String] }) @IsOptional() @IsArray() cities?: string[];
}

@Injectable()
export class OfflineService {
  constructor(@Inject(CACHE_MANAGER) private cache: Cache) {}

  async getSyncDelta(userId: string, lastSyncAt: string, cachedRouteIds: string[], cities: string[]) {
    const since = new Date(lastSyncAt);
    const now = new Date();

    // In production: query DB for routes/schedules updated since lastSyncAt
    // Return only delta to minimise bandwidth
    return {
      syncedAt: now.toISOString(),
      nextSyncRecommendedAt: new Date(now.getTime() + 30 * 60 * 1000).toISOString(),
      updatedRoutes: [],        // Routes modified since lastSyncAt
      updatedSchedules: [],     // Schedule changes (GTFS)
      newAlerts: [],            // Service disruptions
      deletedRouteIds: [],      // Routes to remove from local cache
      version: 1,
    };
  }

  async getOfflineBundle(userId: string, cities: string[]) {
    // Returns a compressed bundle the client stores locally
    return {
      generatedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      cities,
      schedulesByCity: cities.reduce((acc, city) => {
        acc[city] = { metro: [], bus: [], train: [] };
        return acc;
      }, {} as Record<string, any>),
      frequentRoutes: [],      // Top-10 routes in each city
      emergencyContacts: { police: '100', ambulance: '108', women_helpline: '1091' },
      version: 1,
    };
  }
}

@ApiTags('Offline Sync')
@Controller('offline')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class OfflineController {
  constructor(private readonly offlineService: OfflineService) {}

  @Post('sync')
  @ApiOperation({ summary: 'Sync delta — get only what changed since last sync (bandwidth-efficient)' })
  sync(@CurrentUser() user: JwtPayload, @Body() dto: SyncRequestDto) {
    return this.offlineService.getSyncDelta(user.sub, dto.lastSyncAt, dto.cachedRouteIds, dto.cities ?? []);
  }

  @Get('bundle')
  @ApiOperation({ summary: 'Download full offline bundle for selected cities' })
  getBundle(@CurrentUser() user: JwtPayload, @Query('cities') cities: string) {
    return this.offlineService.getOfflineBundle(user.sub, cities?.split(',') ?? []);
  }
}

@Module({
  controllers: [OfflineController],
  providers: [OfflineService],
  exports: [OfflineService],
})
export class OfflineModule {}
