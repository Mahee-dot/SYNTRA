import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { IsString, IsOptional, IsEnum, IsBoolean, IsInt, Min, Max } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import * as bcrypt from 'bcrypt';
import { User } from './entities/user.entity';
import { UserPreferences } from './entities/user-preferences.entity';
import { AccessibilityMode, RouteCategory } from '../../common/enums';

export class UpdateProfileDto {
  @ApiPropertyOptional() @IsOptional() @IsString() name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() avatarUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() fcmToken?: string;
}

export class UpdatePreferencesDto {
  @ApiPropertyOptional() @IsOptional() @IsString() language?: string;
  @ApiPropertyOptional({ enum: AccessibilityMode }) @IsOptional() @IsEnum(AccessibilityMode) accessibilityMode?: AccessibilityMode;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() womenSafetyMode?: boolean;
  @ApiPropertyOptional({ enum: RouteCategory }) @IsOptional() @IsEnum(RouteCategory) defaultRoutePref?: RouteCategory;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(200) @Max(5000) maxWalkingMeters?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() carbonConscious?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() largeFont?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() highContrast?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() voiceNavigation?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() pushNotifications?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() emailNotifications?: boolean;
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private userRepo: Repository<User>,
    @InjectRepository(UserPreferences) private prefsRepo: Repository<UserPreferences>,
  ) {}

  async getProfile(userId: string): Promise<User> {
    const user = await this.userRepo.findOne({
      where: { id: userId, isActive: true },
    });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async updateProfile(userId: string, dto: UpdateProfileDto): Promise<User> {
    await this.userRepo.update(userId, dto);
    return this.getProfile(userId);
  }

  async getPreferences(userId: string): Promise<UserPreferences> {
    const prefs = await this.prefsRepo.findOne({
      where: { user: { id: userId } },
    });
    if (!prefs) {
      // Auto-create default prefs
      const user = await this.userRepo.findOne({ where: { id: userId } });
      if (!user) throw new NotFoundException('User not found');
      const newPrefs = this.prefsRepo.create({ user });
      return this.prefsRepo.save(newPrefs);
    }
    return prefs;
  }

  async updatePreferences(userId: string, dto: UpdatePreferencesDto): Promise<UserPreferences> {
    const prefs = await this.getPreferences(userId);
    Object.assign(prefs, dto);
    return this.prefsRepo.save(prefs);
  }

  async deactivateAccount(userId: string): Promise<void> {
    await this.userRepo.update(userId, { isActive: false });
  }

  async listUsers(page = 1, limit = 20, search?: string) {
    const qb = this.userRepo.createQueryBuilder('u').where('u.deletedAt IS NULL');
    if (search) {
      qb.andWhere('(u.name ILIKE :s OR u.email ILIKE :s OR u.phone ILIKE :s)', {
        s: `%${search}%`,
      });
    }
    const [data, total] = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .orderBy('u.createdAt', 'DESC')
      .getManyAndCount();
    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async updateFcmToken(userId: string, token: string): Promise<void> {
    await this.userRepo.update(userId, { fcmToken: token });
  }

  async getUserStats(userId: string) {
    const user = await this.getProfile(userId);
    return {
      userId,
      memberSince: user.createdAt,
      isPremium: user.isPremium,
      lastLogin: user.lastLoginAt,
    };
  }
}
