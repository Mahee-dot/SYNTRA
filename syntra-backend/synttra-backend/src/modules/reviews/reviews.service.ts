import {
  Injectable, BadRequestException, NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DriverReview } from './entities/review.entity';
import {
  IsString, IsInt, IsOptional, Min, Max,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateReviewDto {
  @ApiProperty() @IsString() driverId: string;
  @ApiProperty({ minimum: 1, maximum: 5 }) @IsInt() @Min(1) @Max(5) rating: number;
  @ApiPropertyOptional() @IsOptional() @IsString() comment?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() journeyId?: string;
}

export class ReportReviewDto {
  @ApiProperty() @IsString() reason: string;
}

@Injectable()
export class ReviewsService {
  constructor(
    @InjectRepository(DriverReview) private reviewRepo: Repository<DriverReview>,
    private eventEmitter: EventEmitter2,
  ) {}

  async createReview(reviewerId: string, dto: CreateReviewDto): Promise<DriverReview> {
    // Prevent duplicate review per journey
    if (dto.journeyId) {
      const existing = await this.reviewRepo.findOne({
        where: { reviewerId, journeyId: dto.journeyId },
      });
      if (existing) throw new BadRequestException('Review already submitted for this journey');
    }

    const review = this.reviewRepo.create({ ...dto, reviewerId });
    const saved = await this.reviewRepo.save(review);

    // Emit so DriversService can recalculate scores
    this.eventEmitter.emit('review.created', { driverId: dto.driverId });
    return saved;
  }

  async getDriverReviews(driverId: string, page = 1, limit = 20) {
    const [data, total] = await this.reviewRepo.findAndCount({
      where: { driverId, status: 'active' },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { data, meta: { total, page, limit } };
  }

  async reportReview(reviewId: string, reportedBy: string, reason: string): Promise<DriverReview> {
    const review = await this.reviewRepo.findOne({ where: { id: reviewId } });
    if (!review) throw new NotFoundException('Review not found');

    review.isReported = true;
    review.reportReason = reason;
    review.status = 'flagged';
    const saved = await this.reviewRepo.save(review);

    this.eventEmitter.emit('review.flagged', { reviewId, reportedBy });
    return saved;
  }

  async getDriverAverageRating(driverId: string): Promise<{ avg: number; total: number }> {
    const result = await this.reviewRepo
      .createQueryBuilder('r')
      .select('AVG(r.rating)', 'avg')
      .addSelect('COUNT(*)', 'total')
      .where('r.driverId = :driverId', { driverId })
      .andWhere("r.status = 'active'")
      .getRawOne();

    return { avg: parseFloat(result?.avg || '0'), total: parseInt(result?.total || '0') };
  }

  // Admin: moderate flagged reviews
  async moderateReview(reviewId: string, action: 'approve' | 'remove'): Promise<void> {
    await this.reviewRepo.update(reviewId, {
      status: action === 'approve' ? 'active' : 'removed',
    });
  }
}
