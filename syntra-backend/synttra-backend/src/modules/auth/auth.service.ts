import {
  Injectable, BadRequestException, UnauthorizedException,
  ConflictException, NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { User } from '../users/entities/user.entity';
import { UserPreferences } from '../users/entities/user-preferences.entity';
import {
  RegisterDto, LoginDto, GoogleAuthDto, PhoneOtpRequestDto,
  PhoneOtpVerifyDto, RefreshTokenDto,
} from './dto/auth.dto';
import { JwtPayload } from '../../common/interfaces';
import { UserRole } from '../../common/enums';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject } from '@nestjs/common';
import { Cache } from 'cache-manager';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private userRepo: Repository<User>,
    @InjectRepository(UserPreferences) private prefRepo: Repository<UserPreferences>,
    private jwtService: JwtService,
    private configService: ConfigService,
    private dataSource: DataSource,
    @Inject(CACHE_MANAGER) private cache: Cache,
    @InjectQueue('notifications') private notifQueue: Queue,
  ) {}

  // ── Registration ────────────────────────────────────────────────────────────

  async register(dto: RegisterDto) {
    if (!dto.email && !dto.phone) {
      throw new BadRequestException('Email or phone number is required');
    }

    const existing = await this.userRepo.findOne({
      where: [
        ...(dto.email ? [{ email: dto.email }] : []),
        ...(dto.phone ? [{ phone: dto.phone }] : []),
      ],
    });
    if (existing) throw new ConflictException('User already exists');

    const passwordHash = await bcrypt.hash(dto.password, 12);

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const user = queryRunner.manager.create(User, {
        name: dto.name,
        email: dto.email,
        phone: dto.phone,
        passwordHash,
        role: UserRole.USER,
      });
      await queryRunner.manager.save(user);

      const prefs = queryRunner.manager.create(UserPreferences, {
        user,
        language: dto.language || 'en',
      });
      await queryRunner.manager.save(prefs);

      await queryRunner.commitTransaction();

      // Queue welcome email
      if (dto.email) {
        await this.notifQueue.add('welcome-email', { userId: user.id, email: dto.email });
      }

      return this.generateTokenPair(user);
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  // ── Login ───────────────────────────────────────────────────────────────────

  async login(dto: LoginDto) {
    const user = await this.userRepo.findOne({
      where: [
        ...(dto.email ? [{ email: dto.email }] : []),
        ...(dto.phone ? [{ phone: dto.phone }] : []),
      ],
      select: ['id', 'email', 'phone', 'passwordHash', 'role', 'isActive'],
    });

    if (!user) throw new UnauthorizedException('Invalid credentials');
    if (!user.isActive) throw new UnauthorizedException('Account is deactivated');
    if (!user.passwordHash) throw new UnauthorizedException('Use OAuth to sign in');

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) throw new UnauthorizedException('Invalid credentials');

    await this.userRepo.update(user.id, { lastLoginAt: new Date() });
    return this.generateTokenPair(user);
  }

  // ── Google OAuth ─────────────────────────────────────────────────────────────

  async googleAuth(profile: {
    googleId: string;
    email: string;
    name: string;
    avatarUrl?: string;
  }) {
    let user = await this.userRepo.findOne({
      where: [{ googleId: profile.googleId }, { email: profile.email }],
    });

    if (!user) {
      const queryRunner = this.dataSource.createQueryRunner();
      await queryRunner.connect();
      await queryRunner.startTransaction();
      try {
        user = queryRunner.manager.create(User, {
          googleId: profile.googleId,
          email: profile.email,
          name: profile.name,
          avatarUrl: profile.avatarUrl,
          emailVerified: true,
          role: UserRole.USER,
        });
        await queryRunner.manager.save(user);

        const prefs = queryRunner.manager.create(UserPreferences, { user });
        await queryRunner.manager.save(prefs);
        await queryRunner.commitTransaction();
      } catch (err) {
        await queryRunner.rollbackTransaction();
        throw err;
      } finally {
        await queryRunner.release();
      }
    } else if (!user.googleId) {
      await this.userRepo.update(user.id, { googleId: profile.googleId, emailVerified: true });
    }

    await this.userRepo.update(user.id, { lastLoginAt: new Date() });
    return this.generateTokenPair(user);
  }

  // ── Phone OTP ────────────────────────────────────────────────────────────────

  async requestOtp(dto: PhoneOtpRequestDto) {
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const key = `otp:${dto.phone}`;
    await this.cache.set(key, otp, 300); // 5 minutes TTL

    // Queue SMS delivery
    await this.notifQueue.add('send-otp-sms', { phone: dto.phone, otp });

    if (this.configService.get('NODE_ENV') === 'development') {
      return { message: 'OTP sent', debug_otp: otp };
    }
    return { message: 'OTP sent to your phone number' };
  }

  async verifyOtp(dto: PhoneOtpVerifyDto) {
    const key = `otp:${dto.phone}`;
    const stored = await this.cache.get<string>(key);

    if (!stored || stored !== dto.otp) {
      throw new UnauthorizedException('Invalid or expired OTP');
    }
    await this.cache.del(key);

    let user = await this.userRepo.findOne({ where: { phone: dto.phone } });
    if (!user) {
      // Auto-register on first OTP verification
      const queryRunner = this.dataSource.createQueryRunner();
      await queryRunner.connect();
      await queryRunner.startTransaction();
      try {
        user = queryRunner.manager.create(User, {
          phone: dto.phone,
          name: 'User',
          phoneVerified: true,
          role: UserRole.USER,
        });
        await queryRunner.manager.save(user);
        const prefs = queryRunner.manager.create(UserPreferences, { user });
        await queryRunner.manager.save(prefs);
        await queryRunner.commitTransaction();
      } catch (err) {
        await queryRunner.rollbackTransaction();
        throw err;
      } finally {
        await queryRunner.release();
      }
    } else {
      await this.userRepo.update(user.id, { phoneVerified: true, lastLoginAt: new Date() });
    }

    return this.generateTokenPair(user);
  }

  // ── Token Management ─────────────────────────────────────────────────────────

  async refreshToken(dto: RefreshTokenDto) {
    try {
      const payload = this.jwtService.verify(dto.refreshToken, {
        secret: this.configService.get('JWT_REFRESH_SECRET'),
      });

      // Check if refresh token is in blacklist
      const blacklisted = await this.cache.get(`blacklist:${dto.refreshToken}`);
      if (blacklisted) throw new UnauthorizedException('Token has been revoked');

      const user = await this.userRepo.findOne({
        where: { id: payload.sub, isActive: true },
      });
      if (!user) throw new UnauthorizedException('User not found');

      // Rotate: blacklist old refresh token
      const exp = payload.exp - Math.floor(Date.now() / 1000);
      if (exp > 0) {
        await this.cache.set(`blacklist:${dto.refreshToken}`, '1', exp);
      }

      return this.generateTokenPair(user);
    } catch (err) {
      if (err instanceof UnauthorizedException) throw err;
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  async logout(userId: string, refreshToken: string) {
    try {
      const payload = this.jwtService.verify(refreshToken, {
        secret: this.configService.get('JWT_REFRESH_SECRET'),
      });
      const exp = payload.exp - Math.floor(Date.now() / 1000);
      if (exp > 0) {
        await this.cache.set(`blacklist:${refreshToken}`, '1', exp);
      }
    } catch {}
    return { message: 'Logged out successfully' };
  }

  // ── Helpers ───────────────────────────────────────────────────────────────────

  private generateTokenPair(user: User) {
    const payload: JwtPayload = { sub: user.id, email: user.email, phone: user.phone, role: user.role };

    const accessToken = this.jwtService.sign(payload, {
      secret: this.configService.get('JWT_ACCESS_SECRET'),
      expiresIn: this.configService.get('JWT_ACCESS_EXPIRES_IN', '15m'),
    });

    const refreshToken = this.jwtService.sign(
      { sub: user.id },
      {
        secret: this.configService.get('JWT_REFRESH_SECRET'),
        expiresIn: this.configService.get('JWT_REFRESH_EXPIRES_IN', '7d'),
      },
    );

    return {
      accessToken,
      refreshToken,
      expiresIn: 900,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        avatarUrl: user.avatarUrl,
      },
    };
  }
}
