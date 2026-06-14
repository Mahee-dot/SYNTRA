import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject } from '@nestjs/common';
import { Cache } from 'cache-manager';
import { TransportMode } from '../../common/enums';

export interface EtaPrediction {
  journeyId: string;
  estimatedArrivalTime: Date;
  remainingSeconds: number;
  confidenceInterval: { lower: number; upper: number };
  factors: {
    trafficDelay: number;
    transitDelay: number;
    weatherImpact: number;
  };
  lastUpdated: Date;
}

@Injectable()
export class EtaService {
  private readonly logger = new Logger(EtaService.name);

  // Traffic multiplier by hour (1.0 = normal, 2.0 = double time)
  private readonly TRAFFIC_MULTIPLIERS: Record<number, number> = {
    0: 0.8, 1: 0.8, 2: 0.8, 3: 0.8, 4: 0.9, 5: 1.0,
    6: 1.3, 7: 1.8, 8: 2.2, 9: 1.9, 10: 1.5, 11: 1.3,
    12: 1.4, 13: 1.3, 14: 1.2, 15: 1.3, 16: 1.5, 17: 2.0,
    18: 2.3, 19: 2.0, 20: 1.6, 21: 1.3, 22: 1.0, 23: 0.9,
  };

  constructor(
    private eventEmitter: EventEmitter2,
    @Inject(CACHE_MANAGER) private cache: Cache,
  ) {}

  async predictEta(
    journeyId: string,
    baseSeconds: number,
    mode: TransportMode,
    departureTime?: Date,
  ): Promise<EtaPrediction> {
    const cacheKey = `eta:${journeyId}`;
    const cached = await this.cache.get<EtaPrediction>(cacheKey);
    if (cached) return cached;

    const dt = departureTime ?? new Date();
    const hour = dt.getHours();
    const trafficMult = this.TRAFFIC_MULTIPLIERS[hour] ?? 1.0;

    // Transit modes are less affected by road traffic
    const modeTrafficFactor =
      [TransportMode.METRO, TransportMode.LOCAL_TRAIN].includes(mode)
        ? 1.0
        : trafficMult;

    const adjustedSeconds = Math.round(baseSeconds * modeTrafficFactor);
    const trafficDelay = Math.max(0, adjustedSeconds - baseSeconds);

    // Simulate transit delay (in production: GTFS-Realtime feed)
    const transitDelay = Math.random() > 0.8 ? Math.floor(Math.random() * 300) : 0;
    const totalSeconds = adjustedSeconds + transitDelay;

    const arrivalTime = new Date(dt.getTime() + totalSeconds * 1000);
    const confidence = this.calcConfidence(mode, totalSeconds);

    const prediction: EtaPrediction = {
      journeyId,
      estimatedArrivalTime: arrivalTime,
      remainingSeconds: totalSeconds,
      confidenceInterval: {
        lower: Math.round(totalSeconds * (1 - confidence)),
        upper: Math.round(totalSeconds * (1 + confidence)),
      },
      factors: { trafficDelay, transitDelay, weatherImpact: 0 },
      lastUpdated: new Date(),
    };

    await this.cache.set(cacheKey, prediction, 60); // 1 min cache

    if (trafficDelay > 300 || transitDelay > 120) {
      this.eventEmitter.emit('eta.significant_change', { journeyId, delay: trafficDelay + transitDelay });
    }

    return prediction;
  }

  async updateEta(journeyId: string, progressFraction: number, originalPrediction: EtaPrediction): Promise<EtaPrediction> {
    const remainingFraction = 1 - progressFraction;
    const newRemaining = Math.round(originalPrediction.remainingSeconds * remainingFraction);
    const newArrival = new Date(Date.now() + newRemaining * 1000);

    const updated: EtaPrediction = {
      ...originalPrediction,
      estimatedArrivalTime: newArrival,
      remainingSeconds: newRemaining,
      lastUpdated: new Date(),
    };

    await this.cache.set(`eta:${journeyId}`, updated, 60);
    return updated;
  }

  private calcConfidence(mode: TransportMode, seconds: number): number {
    // Metro/train are more predictable; cab in traffic is not
    const baseUncertainty = {
      [TransportMode.METRO]: 0.05,
      [TransportMode.LOCAL_TRAIN]: 0.08,
      [TransportMode.BUS]: 0.20,
      [TransportMode.CAB]: 0.25,
      [TransportMode.AUTO_RICKSHAW]: 0.30,
      [TransportMode.WALKING]: 0.10,
      [TransportMode.CYCLING]: 0.12,
      [TransportMode.FERRY]: 0.10,
      [TransportMode.BIKE_TAXI]: 0.18,
    };
    return baseUncertainty[mode] ?? 0.20;
  }
}
