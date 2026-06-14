import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, Index,
} from 'typeorm';
import {
  Controller, Get, Query, Param, UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { IsOptional, IsString, IsNumber } from 'class-validator';
import { Type } from 'class-transformer';
import { Public } from '../../common/decorators';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule, HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject } from '@nestjs/common';
import { Cache } from 'cache-manager';
import { firstValueFrom } from 'rxjs';
import { TransportMode } from '../../common/enums';

// ── Entities ───────────────────────────────────────────────────────────────

@Entity('transit_stops')
@Index(['location'], { spatial: true })
export class TransitStop {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() stopId: string;          // GTFS stop_id
  @Column() name: string;
  @Column({ nullable: true }) code: string;
  @Column({ type: 'enum', enum: TransportMode }) mode: TransportMode;
  @Column({ type: 'float' }) lat: number;
  @Column({ type: 'float' }) lng: number;
  @Column({ type: 'geometry', spatialFeatureType: 'Point', srid: 4326, nullable: true }) location: string;
  @Column({ nullable: true }) city: string;
  @Column({ default: false }) hasElevator: boolean;
  @Column({ default: false }) hasRamp: boolean;
  @Column({ default: false }) isWheelchairAccessible: boolean;
  @Column({ nullable: true }) platformInfo: string;
  @CreateDateColumn() createdAt: Date;
}

@Entity('transit_routes')
export class TransitRoute {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() routeId: string;         // GTFS route_id
  @Column() shortName: string;       // Bus/metro line number
  @Column({ nullable: true }) longName: string;
  @Column({ type: 'enum', enum: TransportMode }) mode: TransportMode;
  @Column({ nullable: true }) color: string;
  @Column({ nullable: true }) agencyId: string;
  @CreateDateColumn() createdAt: Date;
}

@Entity('transit_schedules')
@Index(['stopId', 'routeId'])
export class TransitSchedule {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() stopId: string;
  @Column() routeId: string;
  @Column() arrivalTime: string;     // HH:MM:SS
  @Column() departureTime: string;
  @Column({ type: 'int' }) stopSequence: number;
  @Column({ nullable: true }) headsign: string;
  @Column({ default: 0 }) delaySeconds: number; // Real-time overlay
  @Column({ nullable: true }) lastUpdated: Date;
}

// ── Service ────────────────────────────────────────────────────────────────

@Injectable()
export class TransportService {
  private readonly logger = new Logger(TransportService.name);

  constructor(
    @InjectRepository(TransitStop) private stopRepo: Repository<TransitStop>,
    @InjectRepository(TransitRoute) private routeRepo: Repository<TransitRoute>,
    @InjectRepository(TransitSchedule) private schedRepo: Repository<TransitSchedule>,
    private httpService: HttpService,
    private configService: ConfigService,
    @Inject(CACHE_MANAGER) private cache: Cache,
  ) {}

  async getNearbyStops(lat: number, lng: number, radiusMeters = 800, mode?: TransportMode): Promise<TransitStop[]> {
    const cacheKey = `nearby:${lat.toFixed(3)},${lng.toFixed(3)},${radiusMeters},${mode ?? 'all'}`;
    const cached = await this.cache.get<TransitStop[]>(cacheKey);
    if (cached) return cached;

    const qb = this.stopRepo
      .createQueryBuilder('s')
      .where(
        `ST_DWithin(s.location::geography, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography, :radius)`,
        { lat, lng, radius: radiusMeters },
      )
      .orderBy(
        `ST_Distance(s.location::geography, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography)`,
      )
      .setParameters({ lat, lng })
      .limit(20);

    if (mode) qb.andWhere('s.mode = :mode', { mode });

    const stops = await qb.getMany();
    await this.cache.set(cacheKey, stops, 300); // 5 min
    return stops;
  }

  async getStopArrivals(stopId: string): Promise<any[]> {
    const cacheKey = `arrivals:${stopId}`;
    const cached = await this.cache.get<any[]>(cacheKey);
    if (cached) return cached;

    const schedules = await this.schedRepo.find({
      where: { stopId },
      order: { arrivalTime: 'ASC' },
      take: 10,
    });

    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    const arrivals = schedules.map((s) => {
      const [h, m] = s.arrivalTime.split(':').map(Number);
      const arrMins = h * 60 + m;
      const waitMins = Math.max(0, arrMins - nowMinutes + Math.round(s.delaySeconds / 60));
      return {
        routeId: s.routeId,
        headsign: s.headsign,
        scheduledTime: s.arrivalTime,
        delaySeconds: s.delaySeconds,
        estimatedWaitMinutes: waitMins,
        isRealtime: s.lastUpdated != null,
        status: s.delaySeconds > 120 ? 'DELAYED' : 'ON_TIME',
      };
    });

    await this.cache.set(cacheKey, arrivals, 30); // 30s for live data
    return arrivals;
  }

  async searchStops(query: string, city?: string): Promise<TransitStop[]> {
    const qb = this.stopRepo
      .createQueryBuilder('s')
      .where('s.name ILIKE :q', { q: `%${query}%` })
      .limit(10);
    if (city) qb.andWhere('s.city = :city', { city });
    return qb.getMany();
  }

  async getRoutesByMode(mode: TransportMode): Promise<TransitRoute[]> {
    const cacheKey = `routes:mode:${mode}`;
    const cached = await this.cache.get<TransitRoute[]>(cacheKey);
    if (cached) return cached;
    const routes = await this.routeRepo.find({ where: { mode } });
    await this.cache.set(cacheKey, routes, 3600); // 1h
    return routes;
  }

  async getDownloadableSchedule(city: string, mode: TransportMode): Promise<any> {
    // Returns a compact offline-usable schedule bundle
    const cacheKey = `offline:schedule:${city}:${mode}`;
    const cached = await this.cache.get(cacheKey);
    if (cached) return cached;

    const routes = await this.routeRepo.find({ where: { mode } });
    const bundle = {
      generatedAt: new Date().toISOString(),
      city, mode,
      version: '1.0',
      routes: routes.map((r) => ({
        id: r.routeId,
        name: r.shortName,
        fullName: r.longName,
      })),
      // In production: include compressed stop times & shapes
    };

    await this.cache.set(cacheKey, bundle, 86400); // 24h
    return bundle;
  }
}

// ── Controller ─────────────────────────────────────────────────────────────

@ApiTags('Transport')
@Controller('transport')
export class TransportController {
  constructor(private readonly transportService: TransportService) {}

  @Get('stops/nearby')
  @Public()
  @ApiOperation({ summary: 'Get transit stops near a GPS coordinate' })
  @ApiQuery({ name: 'lat', type: Number })
  @ApiQuery({ name: 'lng', type: Number })
  @ApiQuery({ name: 'radius', type: Number, required: false })
  @ApiQuery({ name: 'mode', enum: TransportMode, required: false })
  getNearby(
    @Query('lat') lat: string,
    @Query('lng') lng: string,
    @Query('radius') radius?: string,
    @Query('mode') mode?: TransportMode,
  ) {
    return this.transportService.getNearbyStops(
      parseFloat(lat), parseFloat(lng),
      radius ? parseInt(radius) : 800,
      mode,
    );
  }

  @Get('stops/search')
  @Public()
  @ApiOperation({ summary: 'Search transit stops by name' })
  searchStops(@Query('q') q: string, @Query('city') city?: string) {
    return this.transportService.searchStops(q, city);
  }

  @Get('stops/:stopId/arrivals')
  @Public()
  @ApiOperation({ summary: 'Get real-time arrivals for a stop (GTFS-RT overlay)' })
  getArrivals(@Param('stopId') stopId: string) {
    return this.transportService.getStopArrivals(stopId);
  }

  @Get('routes/:mode')
  @Public()
  @ApiOperation({ summary: 'Get all routes for a transport mode' })
  getRoutes(@Param('mode') mode: TransportMode) {
    return this.transportService.getRoutesByMode(mode);
  }

  @Get('schedule/download')
  @Public()
  @ApiOperation({ summary: 'Download offline schedule bundle for a city+mode' })
  downloadSchedule(@Query('city') city: string, @Query('mode') mode: TransportMode) {
    return this.transportService.getDownloadableSchedule(city, mode);
  }
}

// ── Module ─────────────────────────────────────────────────────────────────

@Module({
  imports: [
    TypeOrmModule.forFeature([TransitStop, TransitRoute, TransitSchedule]),
    HttpModule,
  ],
  controllers: [TransportController],
  providers: [TransportService],
  exports: [TransportService],
})
export class TransportModule {}
