// reviews.controller.ts
import {
  Controller, Post, Get, Body, Param, Query, UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { ReviewsService, CreateReviewDto, ReportReviewDto } from './reviews.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators';
import { JwtPayload } from '../../common/interfaces';
import { Type } from 'class-transformer';
import { IsOptional, IsNumber } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

class ReviewsQueryDto {
  @ApiPropertyOptional({ default: 1 }) @IsOptional() @Type(() => Number) @IsNumber() page?: number = 1;
  @ApiPropertyOptional({ default: 20 }) @IsOptional() @Type(() => Number) @IsNumber() limit?: number = 20;
}

@ApiTags('Reviews')
@Controller('reviews')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Post()
  @ApiOperation({ summary: 'Submit a driver review' })
  create(@CurrentUser() user: JwtPayload, @Body() dto: CreateReviewDto) {
    return this.reviewsService.createReview(user.sub, dto);
  }

  @Get('driver/:driverId')
  @ApiOperation({ summary: 'Get all reviews for a driver' })
  getDriverReviews(@Param('driverId') driverId: string, @Query() query: ReviewsQueryDto) {
    return this.reviewsService.getDriverReviews(driverId, query.page, query.limit);
  }

  @Post(':id/report')
  @ApiOperation({ summary: 'Report an inappropriate review' })
  report(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: ReportReviewDto,
  ) {
    return this.reviewsService.reportReview(id, user.sub, dto.reason);
  }
}
