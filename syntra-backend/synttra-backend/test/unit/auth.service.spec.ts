import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { getQueueToken } from '@nestjs/bull';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { AuthService } from '../../src/modules/auth/auth.service';
import { User } from '../../src/modules/users/entities/user.entity';
import { UserPreferences } from '../../src/modules/users/entities/user-preferences.entity';
import { UserRole } from '../../src/common/enums';

const mockUser = {
  id: 'user-uuid-1',
  email: 'priya@synttra.app',
  name: 'Priya Sharma',
  role: UserRole.USER,
  isActive: true,
  passwordHash: null as string | null,
  phone: null,
  avatarUrl: null,
  fcmToken: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockUserRepo = {
  findOne: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
  update: jest.fn(),
};

const mockPrefsRepo = {
  create: jest.fn(),
  save: jest.fn(),
};

const mockJwtService = {
  sign: jest.fn().mockReturnValue('mock.jwt.token'),
  verify: jest.fn(),
};

const mockConfigService = {
  get: jest.fn().mockImplementation((key: string) => {
    const config: Record<string, any> = {
      JWT_ACCESS_SECRET: 'test_access_secret',
      JWT_REFRESH_SECRET: 'test_refresh_secret',
      JWT_ACCESS_EXPIRES_IN: '15m',
      JWT_REFRESH_EXPIRES_IN: '7d',
      NODE_ENV: 'test',
    };
    return config[key];
  }),
};

const mockCache = { get: jest.fn(), set: jest.fn(), del: jest.fn() };
const mockQueue = { add: jest.fn() };
const mockDataSource = {
  createQueryRunner: jest.fn().mockReturnValue({
    connect: jest.fn(),
    startTransaction: jest.fn(),
    manager: {
      create: jest.fn().mockImplementation((_cls, data) => data),
      save: jest.fn().mockImplementation((entity) => ({ id: 'new-uuid', ...entity })),
    },
    commitTransaction: jest.fn(),
    rollbackTransaction: jest.fn(),
    release: jest.fn(),
  }),
};

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: getRepositoryToken(User), useValue: mockUserRepo },
        { provide: getRepositoryToken(UserPreferences), useValue: mockPrefsRepo },
        { provide: JwtService, useValue: mockJwtService },
        { provide: ConfigService, useValue: mockConfigService },
        { provide: DataSource, useValue: mockDataSource },
        { provide: CACHE_MANAGER, useValue: mockCache },
        { provide: getQueueToken('notifications'), useValue: mockQueue },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    jest.clearAllMocks();
  });

  // ── Register ───────────────────────────────────────────────────────────────

  describe('register', () => {
    it('should throw BadRequestException if neither email nor phone provided', async () => {
      await expect(service.register({ name: 'Test', password: 'pass12345' } as any)).rejects.toThrow();
    });

    it('should throw ConflictException if user already exists', async () => {
      mockUserRepo.findOne.mockResolvedValue(mockUser);
      await expect(
        service.register({ name: 'Priya', email: 'priya@synttra.app', password: 'pass12345' }),
      ).rejects.toThrow(ConflictException);
    });

    it('should create user and return tokens on success', async () => {
      mockUserRepo.findOne.mockResolvedValue(null);
      const qr = mockDataSource.createQueryRunner();
      qr.manager.save.mockResolvedValue({ ...mockUser, id: 'new-id' });

      const result = await service.register({
        name: 'Priya', email: 'new@synttra.app', password: 'pass12345',
      });

      expect(result).toHaveProperty('accessToken');
      expect(result).toHaveProperty('refreshToken');
    });
  });

  // ── Login ──────────────────────────────────────────────────────────────────

  describe('login', () => {
    it('should throw UnauthorizedException for non-existent user', async () => {
      mockUserRepo.findOne.mockResolvedValue(null);
      await expect(
        service.login({ email: 'ghost@example.com', password: 'pass' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException for wrong password', async () => {
      const hash = await bcrypt.hash('correct_password', 1);
      mockUserRepo.findOne.mockResolvedValue({ ...mockUser, passwordHash: hash });
      await expect(
        service.login({ email: 'priya@synttra.app', password: 'wrong_password' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should return tokens for valid credentials', async () => {
      const hash = await bcrypt.hash('correct_password', 1);
      mockUserRepo.findOne.mockResolvedValue({ ...mockUser, passwordHash: hash });
      mockUserRepo.update.mockResolvedValue(undefined);

      const result = await service.login({ email: 'priya@synttra.app', password: 'correct_password' });

      expect(result).toHaveProperty('accessToken');
      expect(result.user.email).toBe('priya@synttra.app');
    });

    it('should throw for deactivated user', async () => {
      const hash = await bcrypt.hash('pass', 1);
      mockUserRepo.findOne.mockResolvedValue({ ...mockUser, isActive: false, passwordHash: hash });
      await expect(
        service.login({ email: 'priya@synttra.app', password: 'pass' }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  // ── OTP ────────────────────────────────────────────────────────────────────

  describe('requestOtp', () => {
    it('should store OTP in cache and queue SMS', async () => {
      mockCache.set.mockResolvedValue(undefined);
      mockQueue.add.mockResolvedValue(undefined);

      await service.requestOtp({ phone: '+919876543210' });

      expect(mockCache.set).toHaveBeenCalledWith(
        'otp:+919876543210',
        expect.any(String),
        300,
      );
      expect(mockQueue.add).toHaveBeenCalledWith('send-otp-sms', expect.any(Object));
    });
  });

  describe('verifyOtp', () => {
    it('should throw for invalid OTP', async () => {
      mockCache.get.mockResolvedValue('654321');
      await expect(
        service.verifyOtp({ phone: '+919876543210', otp: '000000' }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });
});
