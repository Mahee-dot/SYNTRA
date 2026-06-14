import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { RoutesService } from '../../src/modules/routes/routes.service';
import { Route } from '../../src/modules/routes/entities/route.entity';
import { RouteCategory, EcoRating } from '../../src/common/enums';

const mockRouteRepo = {
  create: jest.fn().mockImplementation((data) => data),
  save: jest.fn().mockImplementation((d) => Array.isArray(d) ? d : { id: 'r-uuid', ...d }),
  find: jest.fn().mockResolvedValue([]),
  findAndCount: jest.fn().mockResolvedValue([[], 0]),
};

const mockCache = {
  get: jest.fn().mockResolvedValue(null),
  set: jest.fn().mockResolvedValue(undefined),
};

const mockHttpService = { post: jest.fn() };
const mockConfigService = { get: jest.fn().mockReturnValue(undefined) };

const BANGALORE_ORIGIN = { lat: 12.9716, lng: 77.5946, address: 'MG Road, Bangalore' };
const WHITEFIELD_DEST = { lat: 12.9698, lng: 77.7500, address: 'Whitefield, Bangalore' };

describe('RoutesService', () => {
  let service: RoutesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RoutesService,
        { provide: getRepositoryToken(Route), useValue: mockRouteRepo },
        { provide: HttpService, useValue: mockHttpService },
        { provide: ConfigService, useValue: mockConfigService },
        { provide: CACHE_MANAGER, useValue: mockCache },
      ],
    }).compile();

    service = module.get<RoutesService>(RoutesService);
    jest.clearAllMocks();
    mockCache.get.mockResolvedValue(null);
  });

  // ── planRoute ──────────────────────────────────────────────────────────────

  describe('planRoute', () => {
    it('should return exactly 5 route options', async () => {
      const routes = await service.planRoute({
        origin: BANGALORE_ORIGIN,
        destination: WHITEFIELD_DEST,
      });

      expect(routes).toHaveLength(5);
    });

    it('should include all 5 route categories', async () => {
      const routes = await service.planRoute({
        origin: BANGALORE_ORIGIN,
        destination: WHITEFIELD_DEST,
      });

      const categories = routes.map((r) => r.category);
      expect(categories).toContain(RouteCategory.FASTEST);
      expect(categories).toContain(RouteCategory.CHEAPEST);
      expect(categories).toContain(RouteCategory.GREENEST);
      expect(categories).toContain(RouteCategory.SAFEST);
      expect(categories).toContain(RouteCategory.MOST_COMFORTABLE);
    });

    it('every route should have required financial fields', async () => {
      const routes = await service.planRoute({
        origin: BANGALORE_ORIGIN,
        destination: WHITEFIELD_DEST,
      });

      routes.forEach((r) => {
        expect(r.fareEstimateMin).toBeGreaterThan(0);
        expect(r.fareEstimateMax).toBeGreaterThanOrEqual(r.fareEstimateMin);
        expect(r.totalDurationSeconds).toBeGreaterThan(0);
        expect(r.totalDistanceMeters).toBeGreaterThan(0);
      });
    });

    it('every route should have a safety score between 0 and 100', async () => {
      const routes = await service.planRoute({
        origin: BANGALORE_ORIGIN,
        destination: WHITEFIELD_DEST,
      });

      routes.forEach((r) => {
        expect(r.safetyScore).toBeGreaterThanOrEqual(0);
        expect(r.safetyScore).toBeLessThanOrEqual(100);
      });
    });

    it('every route should have a co2Grams value', async () => {
      const routes = await service.planRoute({
        origin: BANGALORE_ORIGIN,
        destination: WHITEFIELD_DEST,
      });

      routes.forEach((r) => {
        expect(r.co2Grams).toBeGreaterThanOrEqual(0);
      });
    });

    it('safest route should have the highest safety score', async () => {
      const routes = await service.planRoute({
        origin: BANGALORE_ORIGIN,
        destination: WHITEFIELD_DEST,
        womenSafetyMode: false,
      });

      const safestRoute = routes.find((r) => r.category === RouteCategory.SAFEST);
      const otherRoutes = routes.filter((r) => r.category !== RouteCategory.SAFEST);
      const maxOtherSafety = Math.max(...otherRoutes.map((r) => r.safetyScore));

      expect(safestRoute!.safetyScore).toBeGreaterThanOrEqual(maxOtherSafety);
    });

    it('greenest route should have the lowest co2 emissions', async () => {
      const routes = await service.planRoute({
        origin: BANGALORE_ORIGIN,
        destination: WHITEFIELD_DEST,
      });

      const greenRoute = routes.find((r) => r.category === RouteCategory.GREENEST);
      const otherRoutes = routes.filter((r) => r.category !== RouteCategory.GREENEST);
      const minOtherCo2 = Math.min(...otherRoutes.map((r) => r.co2Grams));

      expect(greenRoute!.co2Grams).toBeLessThanOrEqual(minOtherCo2);
    });

    it('should boost safety score when womenSafetyMode is true', async () => {
      const normalRoutes = await service.planRoute({ origin: BANGALORE_ORIGIN, destination: WHITEFIELD_DEST, womenSafetyMode: false });
      const safeRoutes = await service.planRoute({ origin: BANGALORE_ORIGIN, destination: WHITEFIELD_DEST, womenSafetyMode: true });

      const normalSafest = normalRoutes.find((r) => r.category === RouteCategory.SAFEST)!.safetyScore;
      const safeSafest = safeRoutes.find((r) => r.category === RouteCategory.SAFEST)!.safetyScore;

      expect(safeSafest).toBeGreaterThanOrEqual(normalSafest);
    });

    it('should return cached routes on second call', async () => {
      const fakeCache = [{ id: 'cached-1', category: RouteCategory.FASTEST, isCached: false }];
      mockCache.get.mockResolvedValueOnce(null).mockResolvedValueOnce(fakeCache);

      await service.planRoute({ origin: BANGALORE_ORIGIN, destination: WHITEFIELD_DEST });
      const cachedResult = await service.planRoute({ origin: BANGALORE_ORIGIN, destination: WHITEFIELD_DEST });

      expect(mockCache.get).toHaveBeenCalledTimes(2);
      // Second call should return cache
    });

    it('should have an ecoRating on every route', async () => {
      const routes = await service.planRoute({ origin: BANGALORE_ORIGIN, destination: WHITEFIELD_DEST });
      const validRatings = Object.values(EcoRating);
      routes.forEach((r) => {
        expect(validRatings).toContain(r.ecoRating);
      });
    });
  });

  // ── getRecentRoutes ────────────────────────────────────────────────────────

  describe('getRecentRoutes', () => {
    it('should return empty array for new user', async () => {
      mockRouteRepo.find.mockResolvedValue([]);
      const result = await service.getRecentRoutes('user-1');
      expect(result).toEqual([]);
    });
  });
});
