import { Controller, Post, Get, Body, Query, UseGuards, Param } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { IsArray, IsEnum, IsNumber, ValidateNested, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { CarbonService } from './carbon.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators';
import { JwtPayload } from '../../common/interfaces';
import { TransportMode } from '../../common/enums';

class SegmentDto {
  @ApiProperty({ enum: TransportMode }) @IsEnum(TransportMode) mode: TransportMode;
  @ApiProperty() @IsNumber() distanceKm: number;
}

class CalculateCarbonDto {
  @ApiProperty({ type: [SegmentDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SegmentDto)
  segments: SegmentDto[];
}

@ApiTags('Carbon Footprint')
@Controller('carbon')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class CarbonController {
  constructor(private readonly carbonService: CarbonService) {}

  @Post('calculate')
  @ApiOperation({ summary: 'Calculate CO₂ breakdown for a route' })
  calculate(@Body() dto: CalculateCarbonDto) {
    return this.carbonService.calculateBreakdown(dto.segments);
  }

  @Get('monthly')
  @ApiOperation({ summary: 'Get monthly carbon savings summary' })
  monthly(
    @CurrentUser() user: JwtPayload,
    @Query('year') year?: string,
    @Query('month') month?: string,
  ) {
    const now = new Date();
    return this.carbonService.getMonthlySummary(
      user.sub,
      parseInt(year ?? String(now.getFullYear())),
      parseInt(month ?? String(now.getMonth() + 1)),
    );
  }
}

// ── Module ───────────────────────────────────────────────────────────────────
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CarbonLog } from './carbon.service';

@Module({
  imports: [TypeOrmModule.forFeature([CarbonLog])],
  controllers: [CarbonController],
  providers: [CarbonService],
  exports: [CarbonService],
})
export class CarbonModule {}
