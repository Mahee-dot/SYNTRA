import {
  Controller, Post, Get, Body, Param, UseGuards, Delete, HttpCode, HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { IsNumber, IsString, IsOptional, IsLatitude, IsLongitude } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SafetyService } from './safety.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators';
import { JwtPayload } from '../../common/interfaces';

class SosDto {
  @ApiProperty() @IsLatitude() lat: number;
  @ApiProperty() @IsLongitude() lng: number;
}

class EmergencyContactDto {
  @ApiProperty() @IsString() name: string;
  @ApiProperty() @IsString() phone: string;
  @ApiPropertyOptional() @IsOptional() @IsString() relationship?: string;
}

class SafetyReportDto {
  @ApiProperty() @IsLatitude() lat: number;
  @ApiProperty() @IsLongitude() lng: number;
  @ApiProperty() @IsString() incidentType: string;
  @ApiPropertyOptional() @IsOptional() @IsString() description?: string;
}

class ScoreRouteDto {
  @ApiProperty({ type: [Object] })
  waypoints: Array<{ lat: number; lng: number }>;
  @ApiPropertyOptional() @IsOptional() womenSafetyMode?: boolean;
}

@ApiTags('Safety')
@Controller('safety')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class SafetyController {
  constructor(private readonly safetyService: SafetyService) {}

  @Post('score-route')
  @ApiOperation({ summary: 'Get safety score for a route waypoints array' })
  scoreRoute(@Body() dto: ScoreRouteDto) {
    return this.safetyService.scoreRoute(dto.waypoints, dto.womenSafetyMode ?? false);
  }

  @Post('sos')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Trigger SOS alert — notifies emergency contacts + admin' })
  triggerSos(@CurrentUser() user: JwtPayload, @Body() dto: SosDto) {
    return this.safetyService.triggerSos(user.sub, dto.lat, dto.lng);
  }

  @Get('sos/history')
  @ApiOperation({ summary: 'Get user SOS history' })
  sosHistory(@CurrentUser() user: JwtPayload) {
    return this.safetyService.getSosHistory(user.sub);
  }

  @Post('sos/:id/resolve')
  @ApiOperation({ summary: 'Mark SOS event as resolved (admin)' })
  resolveSos(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.safetyService.resolveSos(id, user.sub);
  }

  @Get('contacts')
  @ApiOperation({ summary: 'Get emergency contacts' })
  getContacts(@CurrentUser() user: JwtPayload) {
    return this.safetyService.getEmergencyContacts(user.sub);
  }

  @Post('contacts')
  @ApiOperation({ summary: 'Add emergency contact' })
  addContact(@CurrentUser() user: JwtPayload, @Body() dto: EmergencyContactDto) {
    return this.safetyService.addEmergencyContact(user.sub, dto);
  }

  @Delete('contacts/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove emergency contact' })
  removeContact(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.safetyService.removeEmergencyContact(user.sub, id);
  }

  @Post('report')
  @ApiOperation({ summary: 'Submit a community safety report' })
  submitReport(@CurrentUser() user: JwtPayload, @Body() dto: SafetyReportDto) {
    return this.safetyService.submitReport(user.sub, dto);
  }

  @Post('journey/:id/share')
  @ApiOperation({ summary: 'Generate live journey share link' })
  shareJourney(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.safetyService.generateShareToken(id, user.sub);
  }
}
