import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn,
  UpdateDateColumn, ManyToOne, JoinColumn, Index,
} from 'typeorm';
import { TransportMode, RouteCategory, SafetyLevel, EcoRating } from '../../../common/enums';

@Entity('route_segments')
export class RouteSegment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'enum', enum: TransportMode })
  mode: TransportMode;

  @Column({ type: 'jsonb' })
  fromPoint: { lat: number; lng: number; name: string; address?: string };

  @Column({ type: 'jsonb' })
  toPoint: { lat: number; lng: number; name: string; address?: string };

  @Column({ type: 'float' })
  distanceMeters: number;

  @Column({ type: 'int' })
  durationSeconds: number;

  @Column({ type: 'numeric', precision: 10, scale: 2, nullable: true })
  fareMin: number;

  @Column({ type: 'numeric', precision: 10, scale: 2, nullable: true })
  fareMax: number;

  @Column({ type: 'float', nullable: true })
  co2Grams: number;

  @Column({ type: 'jsonb', nullable: true })
  transitDetails: Record<string, any>; // bus/metro/train specific info

  @Column({ type: 'jsonb', nullable: true })
  polyline: number[][]; // [[lat, lng], ...]

  @Column({ type: 'int', default: 0 })
  order: number;
}

@Entity('routes')
@Index(['userId', 'createdAt'])
export class Route {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ nullable: true })
  userId: string;

  @Column({ type: 'enum', enum: RouteCategory })
  category: RouteCategory;

  @Column({ type: 'jsonb' })
  origin: { lat: number; lng: number; address: string };

  @Column({ type: 'jsonb' })
  destination: { lat: number; lng: number; address: string };

  @Column({ type: 'int' })
  totalDurationSeconds: number;

  @Column({ type: 'float' })
  totalDistanceMeters: number;

  @Column({ type: 'numeric', precision: 10, scale: 2 })
  fareEstimateMin: number;

  @Column({ type: 'numeric', precision: 10, scale: 2 })
  fareEstimateMax: number;

  @Column({ type: 'float' })
  co2Grams: number;

  @Column({ type: 'float', nullable: true })
  co2Saved: number;

  @Column({ type: 'float', default: 0 })
  safetyScore: number;

  @Column({ type: 'enum', enum: SafetyLevel, nullable: true })
  safetyLevel: SafetyLevel;

  @Column({ type: 'float', default: 0 })
  comfortScore: number;

  @Column({ type: 'float', default: 0 })
  accessibilityScore: number;

  @Column({ type: 'enum', enum: EcoRating, nullable: true })
  ecoRating: EcoRating;

  @Column({ type: 'int', default: 0 })
  transferCount: number;

  @Column({ type: 'jsonb' })
  segments: Partial<RouteSegment>[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ default: false })
  isCached: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
