import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn,
  UpdateDateColumn, OneToOne, JoinColumn,
} from 'typeorm';
import { AccessibilityMode, RouteCategory } from '../../common/enums';
import { User } from './user.entity';

@Entity('user_preferences')
export class UserPreferences {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @OneToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ default: 'en', length: 10 })
  language: string;

  @Column({
    type: 'enum',
    enum: AccessibilityMode,
    default: AccessibilityMode.NONE,
  })
  accessibilityMode: AccessibilityMode;

  @Column({ default: false })
  womenSafetyMode: boolean;

  @Column({
    type: 'enum',
    enum: RouteCategory,
    default: RouteCategory.FASTEST,
  })
  defaultRoutePref: RouteCategory;

  @Column({ default: 1000 })
  maxWalkingMeters: number;

  @Column({ default: false })
  carbonConscious: boolean;

  @Column({ default: false })
  largeFont: boolean;

  @Column({ default: false })
  highContrast: boolean;

  @Column({ default: false })
  voiceNavigation: boolean;

  @Column({ default: true })
  pushNotifications: boolean;

  @Column({ default: true })
  emailNotifications: boolean;

  @UpdateDateColumn()
  updatedAt: Date;
}
