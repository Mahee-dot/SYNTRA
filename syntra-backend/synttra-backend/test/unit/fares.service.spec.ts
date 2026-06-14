import { Test, TestingModule } from '@nestjs/testing';
import { FaresService } from '../../src/modules/fares/fares.module';

describe('FaresService', () => {
  let service: FaresService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [FaresService],
    }).compile();
    service = module.get<FaresService>(FaresService);
  });

  describe('calculateAutoFare', () => {
    it('should calculate Bangalore fare correctly for 5km', () => {
      const result = service.calculateAutoFare({ distanceKm: 5, city: 'bangalore', isNight: false });
      expect(result.baseFare).toBe(30);
      expect(result.governmentRate).toBeGreaterThan(0);
      expect(result.estimatedTotal.min).toBeLessThanOrEqual(result.estimatedTotal.max);
    });

    it('should apply night surcharge when isNight=true', () => {
      const day = service.calculateAutoFare({ distanceKm: 5, city: 'mumbai', isNight: false });
      const night = service.calculateAutoFare({ distanceKm: 5, city: 'mumbai', isNight: true });
      expect(night.governmentRate).toBeGreaterThan(day.governmentRate);
    });

    it('should include waiting charges when waitingMinutes provided', () => {
      const noWait = service.calculateAutoFare({ distanceKm: 3, city: 'delhi', waitingMinutes: 0, isNight: false });
      const withWait = service.calculateAutoFare({ distanceKm: 3, city: 'delhi', waitingMinutes: 10, isNight: false });
      expect(withWait.waitingCharge).toBeGreaterThan(0);
      expect(withWait.governmentRate).toBeGreaterThan(noWait.governmentRate);
    });

    it('should use default fare rules for unknown city', () => {
      const result = service.calculateAutoFare({ distanceKm: 4, city: 'smalltown', isNight: false });
      expect(result.governmentRate).toBeGreaterThan(0);
      expect(result.breakdown).toBeTruthy();
    });

    it('should return surge risk indicator', () => {
      const result = service.calculateAutoFare({ distanceKm: 5 });
      expect(['LOW', 'MEDIUM', 'HIGH']).toContain(result.surgeRisk);
    });

    it('should return anti-surge guidance string', () => {
      const result = service.calculateAutoFare({ distanceKm: 8, city: 'hyderabad' });
      expect(result.antiSurgeGuidance).toContain('₹');
    });
  });

  describe('calculateCabFare', () => {
    it('should return min < max', () => {
      const result = service.calculateCabFare(10, 'bangalore', 'sedan');
      expect(result.min).toBeLessThan(result.max);
    });

    it('should scale with distance', () => {
      const short = service.calculateCabFare(3, 'delhi', 'mini');
      const long = service.calculateCabFare(20, 'delhi', 'mini');
      expect(long.min).toBeGreaterThan(short.min);
    });
  });
});
