import {
  Controller, Post, Get, Patch, Param, Body, Query, UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { DriversService, CreateDriverProfileDto, UpdateLocationDto } from './drivers.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CurrentUser, Roles } from '../../common/decorators';
import { JwtPayload } from '../../common/interfaces';
import { UserRole, DriverStatus } from '../../common/enums';
import { IsEnum, IsOptional, IsNumber } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';

class DriversQueryDto {
  @ApiPropertyOptional({ enum: DriverStatus }) @IsOptional() @IsEnum(DriverStatus) status?: DriverStatus;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() minRating?: number;
  @ApiPropertyOptional({ default: 1 }) @IsOptional() @Type(() => Number) @IsNumber() page?: number = 1;
  @ApiPropertyOptional({ default: 20 }) @IsOptional() @Type(() => Number) @IsNumber() limit?: number = 20;
}

@ApiTags('Drivers')
@Controller('drivers')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class DriversController {
  constructor(private readonly driversService: DriversService) {}

  @Post('profile')
  @ApiOperation({ summary: 'Create driver profile' })
  createProfile(@CurrentUser() user: JwtPayload, @Body() dto: CreateDriverProfileDto) {
    return this.driversService.createProfile(user.sub, dto);
  }

  @Get('me')
  @ApiOperation({ summary: 'Get own driver profile' })
  getMyProfile(@CurrentUser() user: JwtPayload) {
    return this.driversService.getProfileByUserId(user.sub);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get driver profile by ID (public)' })
  getDriver(@Param('id') id: string) {
    return this.driversService.getProfile(id);
  }

  @Post('location')
  @ApiOperation({ summary: 'Update driver live location' })
  updateLocation(@CurrentUser() user: JwtPayload, @Body() dto: UpdateLocationDto) {
    return this.driversService.updateLocation(user.sub, dto.lat, dto.lng);
  }

  @Get()
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'List all drivers (admin)' })
  listDrivers(@Query() query: DriversQueryDto) {
    return this.driversService.listDrivers({
      status: query.status,
      minRating: query.minRating,
      page: query.page ?? 1,
      limit: query.limit ?? 20,
    });
  }

  @Patch(':id/status')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Update driver verification status (admin)' })
  updateStatus(@Param('id') id: string, @Body('status') status: DriverStatus) {
    return this.driversService.updateStatus(id, status);
  }
}
