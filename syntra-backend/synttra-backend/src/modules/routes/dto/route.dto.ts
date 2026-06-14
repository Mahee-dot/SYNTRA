import {
  IsNumber, IsString, IsOptional, IsBoolean, IsEnum,
  ValidateNested, IsLatitude, IsLongitude, IsArray,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { RouteCategory, AccessibilityMode } from '../../../common/enums';

export class CoordinateDto {
  @ApiProperty({ example: 12.9716 })
  @IsLatitude()
  lat: number;

  @ApiProperty({ example: 77.5946 })
  @IsLongitude()
  lng: number;

  @ApiPropertyOptional({ example: 'MG Road Metro Station' })
  @IsOptional()
  @IsString()
  address?: string;
}

export class PlanRouteDto {
  @ApiProperty({ type: CoordinateDto })
  @ValidateNested()
  @Type(() => CoordinateDto)
  origin: CoordinateDto;

  @ApiProperty({ type: CoordinateDto })
  @ValidateNested()
  @Type(() => CoordinateDto)
  destination: CoordinateDto;

  @ApiPropertyOptional({
    enum: RouteCategory,
    description: 'Preferred route category',
  })
  @IsOptional()
  @IsEnum(RouteCategory)
  preferredCategory?: RouteCategory;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  womenSafetyMode?: boolean;

  @ApiPropertyOptional({ enum: AccessibilityMode })
  @IsOptional()
  @IsEnum(AccessibilityMode)
  accessibilityMode?: AccessibilityMode;

  @ApiPropertyOptional({ default: 1000 })
  @IsOptional()
  @IsNumber()
  maxWalkingMeters?: number;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  avoidHighways?: boolean;

  @ApiPropertyOptional({ default: 'en' })
  @IsOptional()
  @IsString()
  language?: string;
}

export class RouteQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  page?: number = 1;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  limit?: number = 20;
}
