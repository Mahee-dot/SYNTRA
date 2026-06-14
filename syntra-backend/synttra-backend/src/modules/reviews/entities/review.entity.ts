import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, Index,
} from 'typeorm';

@Entity('driver_reviews')
@Index(['driverId', 'createdAt'])
export class DriverReview {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  driverId: string;

  @Column()
  reviewerId: string;

  @Column({ nullable: true })
  journeyId: string;

  @Column({ type: 'int' })
  rating: number; // 1-5

  @Column({ type: 'text', nullable: true })
  comment: string;

  @Column({ default: false })
  isReported: boolean;

  @Column({ nullable: true })
  reportReason: string;

  @Column({ default: 'active' })
  status: string; // active | flagged | removed

  @CreateDateColumn()
  createdAt: Date;
}
