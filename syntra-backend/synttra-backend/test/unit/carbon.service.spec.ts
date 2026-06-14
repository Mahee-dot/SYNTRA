import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { CarbonService, CarbonLog } from '../../src/modules/carbon/carbon.service';
import { TransportMode, EcoRating } from '../../src/common/enums';

const mockLogRepo = {
  create: jest.fn().mockImplementation((d) => d),
  save: jest.fn(),
  createQueryBuilder: jest.fn().mockReturnValue({
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue([]),
  }),
};

describe('CarbonService', () => {
  let service: CarbonService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CarbonService,
        { provide: getRepositoryToken(CarbonLog), useValue: mockLogRepo },
      ],
    }).compile();
    service = module.get<CarbonService>(CarbonService);
  });

  describe('calculateBreakdown', () => {
    it('should return 0 CO2 for walking', () => {
      const result = service.calculateBreakdown([
        { mode: TransportMode.WALKING, distanceKm: 2 },
      ]);
      expect(result.totalCo2Grams).toBe(0);
      expect(result.ecoRating).toBe(EcoRating.A_PLUS);
    });

    it('should calculate CO2 for cab correctly', () => {
      const result = service.calculateBreakdown([
        { mode: TransportMode.CAB, distanceKm: 10 },
      ]);
      expect(result.totalCo2Grams).toBe(1920); // 10 * 192
      expect(result.co2SavedVsCab).toBe(0); // same mode
    });

    it('should show savings when using metro vs cab', () => {
      const metro = service.calculateBreakdown([
        { mode: TransportMode.METRO, distanceKm: 10 },
      ]);
      expect(metro.co2SavedVsCab).toBeGreaterThan(0);
    });

    it('should give A+ rating for metro only', () => {
      const result = service.calculateBreakdown([
        { mode: TransportMode.METRO, distanceKm: 5 },
      ]);
      expect([EcoRating.A_PLUS, EcoRating.A]).toContain(result.ecoRating);
    });

    it('should give F rating for long cab trip', () => {
      const result = service.calculateBreakdown([
        { mode: TransportMode.CAB, distanceKm: 50 },
      ]);
      expect(result.ecoRating).toBe(EcoRating.F);
    });

    it('should calculate equivalents', () => {
      const result = service.calculateBreakdown([
        { mode: TransportMode.CAB, distanceKm: 10 },
      ]);
      expect(result.equivalents.kmDrivenEquivalent).toBeGreaterThan(0);
      expect(result.equivalents.smartphoneCharges).toBeGreaterThan(0);
    });

    it('should handle multi-modal routes', () => {
      const result = service.calculateBreakdown([
        { mode: TransportMode.METRO, distanceKm: 8 },
        { mode: TransportMode.WALKING, distanceKm: 0.5 },
        { mode: TransportMode.AUTO_RICKSHAW, distanceKm: 2 },
      ]);
      const expected = 8 * 22 + 0.5 * 0 + 2 * 85;
      expect(result.totalCo2Grams).toBe(Math.round(expected));
    });
  });
});
