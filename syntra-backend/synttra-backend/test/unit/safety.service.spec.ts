import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { SafetyService } from '../../src/modules/safety/safety.service';
import {
  SosEvent, EmergencyContact, SafetyReport, SafetyZone,
} from '../../src/modules/safety/entities/safety.entity';
import { SafetyLevel } from '../../src/common/enums';

const mockSosRepo = {
  create: jest.fn().mockImplementation((d) => d),
  save: jest.fn().mockImplementation((d) => ({ id: 'sos-1', ...d })),
  find: jest.fn().mockResolvedValue([]),
  findOne: jest.fn().mockResolvedValue(null),
};

const mockContactRepo = {
  create: jest.fn().mockImplementation((d) => d),
  save: jest.fn().mockImplementation((d) => ({ id: 'c-1', ...d })),
  find: jest.fn().mockResolvedValue([]),
  update: jest.fn().mockResolvedValue({}),
};

const mockReportRepo = {
  create: jest.fn().mockImplementation((d) => d),
  save: jest.fn().mockImplementation((d) => ({ id: 'rep-1', ...d })),
};

const mockZoneRepo = {};
const mockEventEmitter = { emit: jest.fn() };

describe('SafetyService', () => {
  let service: SafetyService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SafetyService,
        { provide: getRepositoryToken(SosEvent), useValue: mockSosRepo },
        { provide: getRepositoryToken(EmergencyContact), useValue: mockContactRepo },
        { provide: getRepositoryToken(SafetyReport), useValue: mockReportRepo },
        { provide: getRepositoryToken(SafetyZone), useValue: mockZoneRepo },
        { provide: EventEmitter2, useValue: mockEventEmitter },
      ],
    }).compile();

    service = module.get<SafetyService>(SafetyService);
    jest.clearAllMocks();
  });

  describe('scoreRoute', () => {
    it('should return a safety score with all factors', async () => {
      const result = await service.scoreRoute(
        [{ lat: 12.97, lng: 77.59 }],
        false,
        14, // 2pm — daytime
      );

      expect(result.score).toBeGreaterThanOrEqual(0);
      expect(result.score).toBeLessThanOrEqual(100);
      expect(result.level).toBeDefined();
      expect(result.factors).toHaveProperty('lightingScore');
      expect(result.factors).toHaveProperty('crimeScore');
      expect(result.nearbyEmergencyServices).toBeDefined();
    });

    it('should give a lower score at night with women safety mode on', async () => {
      const daytime = await service.scoreRoute([{ lat: 12.97, lng: 77.59 }], false, 14);
      const nightWomen = await service.scoreRoute([{ lat: 12.97, lng: 77.59 }], true, 23);

      expect(nightWomen.score).toBeLessThan(daytime.score);
    });

    it('should categorise score correctly', async () => {
      const result = await service.scoreRoute([{ lat: 12.97, lng: 77.59 }], false, 10);
      const validLevels: SafetyLevel[] = [
        SafetyLevel.VERY_SAFE,
        SafetyLevel.SAFE,
        SafetyLevel.MODERATE,
        SafetyLevel.UNSAFE,
      ];
      expect(validLevels).toContain(result.level);
    });
  });

  describe('triggerSos', () => {
    it('should create SOS event and emit event', async () => {
      mockContactRepo.find.mockResolvedValue([
        { name: 'Mom', phone: '+919876543210' },
      ]);

      const result = await service.triggerSos('user-1', 12.97, 77.59);

      expect(mockSosRepo.save).toHaveBeenCalled();
      expect(mockEventEmitter.emit).toHaveBeenCalledWith(
        'safety.sos.triggered',
        expect.objectContaining({ userId: 'user-1', lat: 12.97, lng: 77.59 }),
      );
    });
  });

  describe('addEmergencyContact', () => {
    it('should create and return emergency contact', async () => {
      const result = await service.addEmergencyContact('user-1', {
        name: 'Priya',
        phone: '+919876543210',
        relationship: 'Sister',
      });

      expect(mockContactRepo.save).toHaveBeenCalled();
    });
  });

  describe('generateShareToken', () => {
    it('should return a share URL and expiry date', async () => {
      const result = await service.generateShareToken('journey-1', 'user-1');

      expect(result.shareUrl).toContain('/share/');
      expect(result.expiresAt).toBeInstanceOf(Date);
      expect(result.expiresAt.getTime()).toBeGreaterThan(Date.now());
    });
  });
});
