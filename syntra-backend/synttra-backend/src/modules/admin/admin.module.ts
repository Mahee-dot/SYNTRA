import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import {
  Controller, Get, Patch, Delete, Body, Param, Query, UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators';
import { UserRole, DriverStatus } from '../../common/enums';
import { User } from '../users/entities/user.entity';
import { Driver } from '../drivers/entities/driver.entity';
import { DriverReview } from '../reviews/entities/review.entity';
import { SosEvent } from '../safety/entities/safety.entity';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

class AdminQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() search?: string;
  @ApiPropertyOptional() @IsOptional() page?: number = 1;
  @ApiPropertyOptional() @IsOptional() limit?: number = 20;
}

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(User) private userRepo: Repository<User>,
    @InjectRepository(Driver) private driverRepo: Repository<Driver>,
    @InjectRepository(DriverReview) private reviewRepo: Repository<DriverReview>,
    @InjectRepository(SosEvent) private sosRepo: Repository<SosEvent>,
    private dataSource: DataSource,
  ) {}

  // ── Users ─────────────────────────────────────────────────────────────────

  async listUsers(page = 1, limit = 20, search?: string) {
    const qb = this.userRepo.createQueryBuilder('u');
    if (search) qb.where('u.name ILIKE :s OR u.email ILIKE :s OR u.phone ILIKE :s', { s: `%${search}%` });
    const [data, total] = await qb.skip((page - 1) * limit).take(limit).orderBy('u.createdAt', 'DESC').getManyAndCount();
    return { data, meta: { total, page, limit } };
  }

  async suspendUser(userId: string): Promise<void> {
    await this.userRepo.update(userId, { isActive: false });
  }

  async activateUser(userId: string): Promise<void> {
    await this.userRepo.update(userId, { isActive: true });
  }

  // ── Drivers ────────────────────────────────────────────────────────────────

  async listDrivers(page = 1, limit = 20, status?: DriverStatus) {
    const qb = this.driverRepo.createQueryBuilder('d');
    if (status) qb.where('d.status = :status', { status });
    const [data, total] = await qb.skip((page - 1) * limit).take(limit).orderBy('d.createdAt', 'DESC').getManyAndCount();
    return { data, meta: { total, page, limit } };
  }

  async verifyDriver(driverId: string): Promise<void> {
    await this.driverRepo.update(driverId, { status: DriverStatus.VERIFIED, isVerified: true });
  }

  async suspendDriver(driverId: string): Promise<void> {
    await this.driverRepo.update(driverId, { status: DriverStatus.SUSPENDED });
  }

  async banDriver(driverId: string): Promise<void> {
    await this.driverRepo.update(driverId, { status: DriverStatus.BANNED });
  }

  // ── Reviews ────────────────────────────────────────────────────────────────

  async listFlaggedReviews(page = 1, limit = 20) {
    const [data, total] = await this.reviewRepo.findAndCount({
      where: { status: 'flagged' },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { data, meta: { total, page, limit } };
  }

  async moderateReview(reviewId: string, action: 'approve' | 'remove'): Promise<void> {
    await this.reviewRepo.update(reviewId, { status: action === 'approve' ? 'active' : 'removed' });
  }

  // ── Incidents ─────────────────────────────────────────────────────────────

  async listSosEvents(page = 1, limit = 20, resolved?: boolean) {
    const where = resolved !== undefined ? { resolved } : {};
    const [data, total] = await this.sosRepo.findAndCount({
      where, order: { createdAt: 'DESC' }, skip: (page - 1) * limit, take: limit,
    });
    return { data, meta: { total, page, limit } };
  }

  // ── Analytics ─────────────────────────────────────────────────────────────

  async getDashboardStats() {
    const [totalUsers, activeUsers, totalDrivers, verifiedDrivers, totalReviews, openSos] =
      await Promise.all([
        this.userRepo.count(),
        this.userRepo.count({ where: { isActive: true } }),
        this.driverRepo.count(),
        this.driverRepo.count({ where: { isVerified: true } }),
        this.reviewRepo.count({ where: { status: 'active' } }),
        this.sosRepo.count({ where: { resolved: false } }),
      ]);

    return {
      users: { total: totalUsers, active: activeUsers, inactive: totalUsers - activeUsers },
      drivers: { total: totalDrivers, verified: verifiedDrivers, pending: totalDrivers - verifiedDrivers },
      reviews: { total: totalReviews },
      safety: { openSosEvents: openSos },
      generatedAt: new Date().toISOString(),
    };
  }
}

// ── Controller ─────────────────────────────────────────────────────────────

@ApiTags('Admin')
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
@ApiBearerAuth()
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Dashboard KPIs and system health' })
  getDashboard() { return this.adminService.getDashboardStats(); }

  // Users
  @Get('users')
  @ApiOperation({ summary: 'List all users with search/pagination' })
  listUsers(@Query() q: AdminQueryDto) { return this.adminService.listUsers(q.page, q.limit, q.search); }

  @Patch('users/:id/suspend')
  @ApiOperation({ summary: 'Suspend a user account' })
  suspendUser(@Param('id') id: string) { return this.adminService.suspendUser(id); }

  @Patch('users/:id/activate')
  @ApiOperation({ summary: 'Re-activate a suspended user' })
  activateUser(@Param('id') id: string) { return this.adminService.activateUser(id); }

  // Drivers
  @Get('drivers')
  @ApiOperation({ summary: 'List all drivers' })
  listDrivers(@Query() q: AdminQueryDto) { return this.adminService.listDrivers(q.page, q.limit); }

  @Patch('drivers/:id/verify')
  @ApiOperation({ summary: 'Verify a driver' })
  verifyDriver(@Param('id') id: string) { return this.adminService.verifyDriver(id); }

  @Patch('drivers/:id/suspend')
  @ApiOperation({ summary: 'Suspend a driver' })
  suspendDriver(@Param('id') id: string) { return this.adminService.suspendDriver(id); }

  @Patch('drivers/:id/ban')
  @ApiOperation({ summary: 'Permanently ban a driver' })
  banDriver(@Param('id') id: string) { return this.adminService.banDriver(id); }

  // Reviews
  @Get('reviews/flagged')
  @ApiOperation({ summary: 'List flagged reviews awaiting moderation' })
  flaggedReviews(@Query() q: AdminQueryDto) { return this.adminService.listFlaggedReviews(q.page, q.limit); }

  @Patch('reviews/:id/moderate')
  @ApiOperation({ summary: 'Approve or remove a flagged review' })
  moderateReview(@Param('id') id: string, @Body('action') action: 'approve' | 'remove') {
    return this.adminService.moderateReview(id, action);
  }

  // Safety Incidents
  @Get('sos')
  @ApiOperation({ summary: 'List SOS events (admin)' })
  listSos(@Query('resolved') resolved?: string) {
    return this.adminService.listSosEvents(1, 50, resolved ? resolved === 'true' : undefined);
  }
}

// ── Module ─────────────────────────────────────────────────────────────────

@Module({
  imports: [TypeOrmModule.forFeature([User, Driver, DriverReview, SosEvent])],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
