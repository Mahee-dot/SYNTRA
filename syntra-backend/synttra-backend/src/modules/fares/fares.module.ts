import { Injectable } from '@nestjs/common';
import { Controller, Post, Get, Body, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { IsNumber, IsString, IsOptional, IsBoolean } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Public } from '../../common/decorators';

// City-specific fare rules (would be in DB in production)
const CITY_FARE_RULES: Record<string, { baseFare: number; perKm: number; perMin: number; nightMultiplier: number }> = {
  mumbai:    { baseFare: 21, perKm: 13.58, perMin: 1.50, nightMultiplier: 1.25 },
  delhi:     { baseFare: 25, perKm: 9.5,   perMin: 1.00, nightMultiplier: 1.25 },
  bangalore: { baseFare: 30, perKm: 15,    perMin: 1.50, nightMultiplier: 1.25 },
  hyderabad: { baseFare: 25, perKm: 14,    perMin: 1.50, nightMultiplier: 1.25 },
  pune:      { baseFare: 19, perKm: 14.9,  perMin: 1.00, nightMultiplier: 1.50 },
  chennai:   { baseFare: 25, perKm: 12,    perMin: 1.00, nightMultiplier: 1.25 },
  kolkata:   { baseFare: 25, perKm: 12,    perMin: 0.50, nightMultiplier: 1.20 },
  ahmedabad: { baseFare: 18, perKm: 13,    perMin: 0.80, nightMultiplier: 1.25 },
  default:   { baseFare: 25, perKm: 12,    perMin: 1.00, nightMultiplier: 1.25 },
};

export class AutoFareRequestDto {
  @ApiProperty() @IsNumber() distanceKm: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() waitingMinutes?: number;
  @ApiPropertyOptional({ example: 'bangalore' }) @IsOptional() @IsString() city?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isNight?: boolean;
}

export interface FareEstimate {
  baseFare: number;
  distanceCharge: number;
  waitingCharge: number;
  nightSurcharge: number;
  estimatedTotal: { min: number; max: number };
  governmentRate: number;
  marketRate: { min: number; max: number };
  surgeRisk: 'LOW' | 'MEDIUM' | 'HIGH';
  surgeAlert: boolean;
  breakdown: string;
  antiSurgeGuidance: string;
}

@Injectable()
export class FaresService {
  calculateAutoFare(dto: AutoFareRequestDto): FareEstimate {
    const rules = CITY_FARE_RULES[dto.city?.toLowerCase() ?? 'default'] ?? CITY_FARE_RULES.default;
    const isNight = dto.isNight ?? (new Date().getHours() < 6 || new Date().getHours() > 22);

    const distCharge = Math.max(0, dto.distanceKm - 1) * rules.perKm;
    const waitCharge = (dto.waitingMinutes ?? 0) * rules.perMin;
    const nightSurcharge = isNight ? rules.baseFare * (rules.nightMultiplier - 1) : 0;
    const govRate = Math.round(rules.baseFare + distCharge + waitCharge + nightSurcharge);

    const hour = new Date().getHours();
    const isPeak = (hour >= 8 && hour <= 10) || (hour >= 17 && hour <= 20);
    const surgeRisk = isPeak ? 'HIGH' : hour >= 7 && hour <= 22 ? 'MEDIUM' : 'LOW';
    const surgeMultiplier = isPeak ? 1.3 : 1.1;
    const marketMax = Math.round(govRate * surgeMultiplier);

    return {
      baseFare: rules.baseFare,
      distanceCharge: Math.round(distCharge),
      waitingCharge: Math.round(waitCharge),
      nightSurcharge: Math.round(nightSurcharge),
      estimatedTotal: { min: govRate, max: Math.round(govRate * 1.15) },
      governmentRate: govRate,
      marketRate: { min: govRate, max: marketMax },
      surgeRisk,
      surgeAlert: isPeak,
      breakdown: `Base ₹${rules.baseFare} + Distance ₹${Math.round(distCharge)} + Waiting ₹${Math.round(waitCharge)}${isNight ? ` + Night ₹${Math.round(nightSurcharge)}` : ''}`,
      antiSurgeGuidance: surgeRisk === 'HIGH'
        ? 'Peak hour — government rate is ₹' + govRate + '. Refuse if driver asks more than ₹' + marketMax
        : 'Fair pricing expected. Government rate: ₹' + govRate,
    };
  }

  calculateCabFare(distanceKm: number, city = 'bangalore', vehicleClass = 'mini'): any {
    const perKmRates: Record<string, Record<string, number>> = {
      mini:  { bangalore: 10, delhi: 9, mumbai: 12, default: 10 },
      sedan: { bangalore: 14, delhi: 12, mumbai: 16, default: 13 },
      suv:   { bangalore: 18, delhi: 16, mumbai: 20, default: 17 },
    };
    const rate = perKmRates[vehicleClass]?.[city] ?? perKmRates[vehicleClass]?.default ?? 12;
    const base = 30;
    const fare = Math.round(base + distanceKm * rate);
    return { min: Math.max(50, fare - 20), max: fare + 30, vehicleClass, city };
  }
}

@ApiTags('Fares')
@Controller('fares')
export class FaresController {
  constructor(private readonly faresService: FaresService) {}

  @Post('auto/estimate')
  @Public()
  @ApiOperation({ summary: 'Get government-validated auto-rickshaw fare estimate with surge protection' })
  autoFare(@Body() dto: AutoFareRequestDto) {
    return this.faresService.calculateAutoFare(dto);
  }

  @Get('cab/estimate')
  @Public()
  @ApiOperation({ summary: 'Get cab fare estimate by distance and vehicle class' })
  cabFare(
    @Query('distanceKm') dist: string,
    @Query('city') city?: string,
    @Query('vehicleClass') cls?: string,
  ) {
    return this.faresService.calculateCabFare(parseFloat(dist), city, cls);
  }
}

// ── Module ───────────────────────────────────────────────────────────────────
import { Module } from '@nestjs/common';

@Module({
  controllers: [FaresController],
  providers: [FaresService],
  exports: [FaresService],
})
export class FaresModule {}
