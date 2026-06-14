import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index,
} from 'typeorm';
import { JourneyStatus, RouteCategory } from '../../common/enums';
import {
  Controller, Post, Get, Patch, Param, Body, UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { IsString, IsOptional, IsNumber, Min, Max, IsLatitude, IsLongitude } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators';
import { JwtPayload } from '../../common/interfaces';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

// ── Entity ─────────────────────────────────────────────────────────────────

@Entity('journeys')
@Index(['userId', 'status'])
export class Journey {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() userId: string;
  @Column({ nullable: true }) routeId: string;
  @Column({ type: 'enum', enum: JourneyStatus, default: JourneyStatus.PLANNED }) status: JourneyStatus;
  @Column({ type: 'enum', enum: RouteCategory, nullable: true }) routeCategory: RouteCategory;
  @Column({ type: 'jsonb' }) origin: { lat: number; lng: number; address: string };
  @Column({ type: 'jsonb' }) destination: { lat: number; lng: number; address: string };
  @Column({ nullable: true }) scheduledAt: Date;
  @Column({ nullable: true }) startedAt: Date;
  @Column({ nullable: true }) completedAt: Date;
  @Column({ nullable: true }) cancelledAt: Date;
  @Column({ nullable: true }) currentSegmentIndex: number;
  @Column({ type: 'geometry', spatialFeatureType: 'Point', srid: 4326, nullable: true }) currentLocation: string;
  @Column({ type: 'float', nullable: true }) currentLat: number;
  @Column({ type: 'float', nullable: true }) currentLng: number;
  @Column({ type: 'float', nullable: true }) progressFraction: number;
  @Column({ nullable: true }) estimatedArrival: Date;
  @Column({ type: 'numeric', precision: 10, scale: 2, nullable: true }) actualFare: number;
  @Column({ type: 'float', nullable: true }) actualCo2Grams: number;
  @Column({ type: 'jsonb', nullable: true }) shareToken: string;
  @Column({ default: false }) isShared: boolean;
  @CreateDateColumn() createdAt: Date;
  @UpdateDateColumn() updatedAt: Date;
}

// ── DTOs ───────────────────────────────────────────────────────────────────

class StartJourneyDto {
  @ApiPropertyOptional() @IsOptional() @IsString() routeId?: string;
  @ApiProperty() origin: { lat: number; lng: number; address: string };
  @ApiProperty() destination: { lat: number; lng: number; address: string };
}

class UpdateLocationDto {
  @ApiProperty() @IsLatitude() lat: number;
  @ApiProperty() @IsLongitude() lng: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(1) progress?: number;
}

// ── Service ────────────────────────────────────────────────────────────────

@Injectable()
export class JourneyService {
  constructor(
    @InjectRepository(Journey) private journeyRepo: Repository<Journey>,
    private eventEmitter: EventEmitter2,
  ) {}

  async startJourney(userId: string, dto: StartJourneyDto): Promise<Journey> {
    const journey = this.journeyRepo.create({
      userId,
      routeId: dto.routeId,
      origin: dto.origin,
      destination: dto.destination,
      status: JourneyStatus.ACTIVE,
      startedAt: new Date(),
    });
    const saved = await this.journeyRepo.save(journey);
    this.eventEmitter.emit('journey.started', { journeyId: saved.id, userId });
    return saved;
  }

  async updateLocation(journeyId: string, userId: string, lat: number, lng: number, progress?: number): Promise<Journey> {
    const journey = await this.getJourney(journeyId, userId);
    journey.currentLat = lat;
    journey.currentLng = lng;
    if (progress !== undefined) journey.progressFraction = progress;
    journey.currentLocation = () => `ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)` as any;

    const saved = await this.journeyRepo.save(journey);
    this.eventEmitter.emit('journey.location_updated', { journeyId, userId, lat, lng, progress });
    return saved;
  }

  async completeJourney(journeyId: string, userId: string): Promise<Journey> {
    const journey = await this.getJourney(journeyId, userId);
    journey.status = JourneyStatus.COMPLETED;
    journey.completedAt = new Date();
    journey.progressFraction = 1.0;
    const saved = await this.journeyRepo.save(journey);
    this.eventEmitter.emit('journey.completed', { journeyId, userId });
    return saved;
  }

  async cancelJourney(journeyId: string, userId: string): Promise<Journey> {
    const journey = await this.getJourney(journeyId, userId);
    journey.status = JourneyStatus.CANCELLED;
    journey.cancelledAt = new Date();
    return this.journeyRepo.save(journey);
  }

  async getJourney(journeyId: string, userId: string): Promise<Journey> {
    const j = await this.journeyRepo.findOne({ where: { id: journeyId, userId } });
    if (!j) throw new NotFoundException('Journey not found');
    return j;
  }

  async getActiveJourney(userId: string): Promise<Journey | null> {
    return this.journeyRepo.findOne({ where: { userId, status: JourneyStatus.ACTIVE } });
  }

  async getHistory(userId: string, page = 1, limit = 20) {
    const [data, total] = await this.journeyRepo.findAndCount({
      where: { userId },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { data, meta: { total, page, limit } };
  }
}

// ── Controller ─────────────────────────────────────────────────────────────

@ApiTags('Journey')
@Controller('journeys')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class JourneyController {
  constructor(private readonly journeyService: JourneyService) {}

  @Post()
  @ApiOperation({ summary: 'Start a new journey' })
  start(@CurrentUser() user: JwtPayload, @Body() dto: StartJourneyDto) {
    return this.journeyService.startJourney(user.sub, dto);
  }

  @Get('active')
  @ApiOperation({ summary: 'Get current active journey' })
  getActive(@CurrentUser() user: JwtPayload) {
    return this.journeyService.getActiveJourney(user.sub);
  }

  @Get('history')
  @ApiOperation({ summary: 'Get journey history' })
  getHistory(@CurrentUser() user: JwtPayload) {
    return this.journeyService.getHistory(user.sub);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get journey by ID' })
  get(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.journeyService.getJourney(id, user.sub);
  }

  @Patch(':id/location')
  @ApiOperation({ summary: 'Update live location during active journey' })
  updateLocation(@Param('id') id: string, @CurrentUser() user: JwtPayload, @Body() dto: UpdateLocationDto) {
    return this.journeyService.updateLocation(id, user.sub, dto.lat, dto.lng, dto.progress);
  }

  @Patch(':id/complete')
  @ApiOperation({ summary: 'Mark journey as completed' })
  complete(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.journeyService.completeJourney(id, user.sub);
  }

  @Patch(':id/cancel')
  @ApiOperation({ summary: 'Cancel an active journey' })
  cancel(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.journeyService.cancelJourney(id, user.sub);
  }
}

// ── Module ─────────────────────────────────────────────────────────────────

@Module({
  imports: [TypeOrmModule.forFeature([Journey])],
  controllers: [JourneyController],
  providers: [JourneyService],
  exports: [JourneyService],
})
export class JourneyModule {}
