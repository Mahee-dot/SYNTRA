import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Driver } from './entities/driver.entity';
import { DriverStatus, UserRole } from '../../common/enums';
import {
  IsString, IsOptional, IsEnum, IsLatitude, IsLongitude,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateDriverProfileDto {
  @ApiProperty() @IsString() name: string;
  @ApiProperty() @IsString() vehicleType: string;
  @ApiProperty() @IsString() vehicleNumber: string;
  @ApiPropertyOptional() @IsOptional() @IsString() vehicleModel?: string;
  @ApiProperty() @IsString() licenseNumber: string;
}

export class UpdateLocationDto {
  @ApiProperty() @IsLatitude() lat: number;
  @ApiProperty() @IsLongitude() lng: number;
}

@Injectable()
export class DriversService {
  constructor(@InjectRepository(Driver) private driverRepo: Repository<Driver>) {}

  async createProfile(userId: string, dto: CreateDriverProfileDto): Promise<Driver> {
    const existing = await this.driverRepo.findOne({ where: { userId } });
    if (existing) return existing;

    const driver = this.driverRepo.create({ ...dto, userId });
    return this.driverRepo.save(driver);
  }

  async getProfile(driverId: string): Promise<Driver> {
    const driver = await this.driverRepo.findOne({ where: { id: driverId } });
    if (!driver) throw new NotFoundException('Driver not found');
    return driver;
  }

  async getProfileByUserId(userId: string): Promise<Driver> {
    const driver = await this.driverRepo.findOne({ where: { userId } });
    if (!driver) throw new NotFoundException('Driver profile not found');
    return driver;
  }

  async updateLocation(userId: string, lat: number, lng: number): Promise<void> {
    await this.driverRepo
      .createQueryBuilder()
      .update()
      .set({
        lastActiveAt: new Date(),
        currentLocation: () => `ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)`,
      })
      .where('userId = :userId', { userId })
      .execute();
  }

  async listDrivers(filters: {
    status?: DriverStatus;
    minRating?: number;
    page: number;
    limit: number;
  }) {
    const qb = this.driverRepo.createQueryBuilder('driver');

    if (filters.status) qb.andWhere('driver.status = :status', { status: filters.status });
    if (filters.minRating) qb.andWhere('driver.averageRating >= :r', { r: filters.minRating });

    const [data, total] = await qb
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getManyAndCount();

    return { data, meta: { total, page: filters.page, limit: filters.limit } };
  }

  async updateStatus(driverId: string, status: DriverStatus): Promise<Driver> {
    await this.driverRepo.update(driverId, {
      status,
      isVerified: status === DriverStatus.VERIFIED,
    });
    return this.getProfile(driverId);
  }

  async recalculateScores(driverId: string, avgRating: number, totalReviews: number): Promise<void> {
    const safetyScore = Math.min(100, 40 + avgRating * 12);
    const reliabilityScore = Math.min(100, 30 + totalReviews * 0.1 + avgRating * 10);
    await this.driverRepo.update(driverId, {
      averageRating: avgRating,
      totalReviews,
      safetyScore,
      reliabilityScore,
    });
  }
}
