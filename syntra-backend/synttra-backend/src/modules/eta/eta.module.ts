import { Controller, Post, Get, Body, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { IsString, IsNumber, IsEnum, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { EtaService } from './eta.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TransportMode } from '../../common/enums';

class PredictEtaDto {
  @ApiProperty() @IsString() journeyId: string;
  @ApiProperty() @IsNumber() baseSeconds: number;
  @ApiProperty({ enum: TransportMode }) @IsEnum(TransportMode) mode: TransportMode;
}

@ApiTags('ETA')
@Controller('eta')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class EtaController {
  constructor(private readonly etaService: EtaService) {}

  @Post('predict')
  @ApiOperation({ summary: 'Predict ETA for a journey segment' })
  predict(@Body() dto: PredictEtaDto) {
    return this.etaService.predictEta(dto.journeyId, dto.baseSeconds, dto.mode);
  }
}

// ── Module ───────────────────────────────────────────────────────────────────
import { Module } from '@nestjs/common';

@Module({
  controllers: [EtaController],
  providers: [EtaService],
  exports: [EtaService],
})
export class EtaModule {}
