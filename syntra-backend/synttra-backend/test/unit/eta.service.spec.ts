import { Test, TestingModule } from '@nestjs/testing';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { EtaService } from '../../src/modules/eta/eta.service';
import { TransportMode } from '../../src/common/enums';

const mockCache = {
  get: jest.fn().mockResolvedValue(null),
  set: jest.fn().mockResolvedValue(undefined),
};

const mockEventEmitter = { emit: jest.fn() };

describe('EtaService', () => {
  let service: EtaService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EtaService,
        { provide: EventEmitter2, useValue: mockEventEmitter },
        { provide: CACHE_MANAGER, useValue: mockCache },
      ],
    }).compile();
    service = module.get<EtaService>(EtaService);
    jest.clearAllMocks();
  });

  it('should return a valid ETA prediction for metro', async () => {
    const result = await service.predictEta('j-1', 1800, TransportMode.METRO);

    expect(result.journeyId).toBe('j-1');
    expect(result.remainingSeconds).toBeGreaterThan(0);
    expect(result.estimatedArrivalTime).toBeInstanceOf(Date);
    expect(result.confidenceInterval.lower).toBeGreaterThan(0);
    expect(result.confidenceInterval.upper).toBeGreaterThan(result.confidenceInterval.lower);
  });

  it('should cache the ETA prediction', async () => {
    await service.predictEta('j-1', 1800, TransportMode.METRO);
    expect(mockCache.set).toHaveBeenCalledWith('eta:j-1', expect.any(Object), 60);
  });

  it('should return cached result on second call', async () => {
    const cachedPrediction = {
      journeyId: 'j-1',
      remainingSeconds: 900,
      estimatedArrivalTime: new Date(),
      confidenceInterval: { lower: 850, upper: 950 },
      factors: { trafficDelay: 0, transitDelay: 0, weatherImpact: 0 },
      lastUpdated: new Date(),
    };
    mockCache.get.mockResolvedValue(cachedPrediction);

    const result = await service.predictEta('j-1', 1800, TransportMode.METRO);
    expect(result.remainingSeconds).toBe(900);
  });

  it('metro should have lower uncertainty than cab', async () => {
    // Metro is more predictable — confidence interval spread should be smaller
    const metroPred = await service.predictEta('j-metro', 1800, TransportMode.METRO, new Date());
    mockCache.get.mockResolvedValue(null);
    const cabPred = await service.predictEta('j-cab', 1800, TransportMode.CAB, new Date());

    const metroSpread = metroPred.confidenceInterval.upper - metroPred.confidenceInterval.lower;
    const cabSpread = cabPred.confidenceInterval.upper - cabPred.confidenceInterval.lower;
    expect(metroSpread).toBeLessThan(cabSpread);
  });
});
