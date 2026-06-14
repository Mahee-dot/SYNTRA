import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject } from '@nestjs/common';
import { Cache } from 'cache-manager';
import { firstValueFrom } from 'rxjs';
import * as crypto from 'crypto';
import { Route, RouteSegment } from './entities/route.entity';
import { PlanRouteDto } from './dto/route.dto';
import {
  TransportMode, RouteCategory, SafetyLevel, EcoRating, AccessibilityMode,
} from '../../common/enums';

interface RouteInput {
  origin: { lat: number; lng: number; address?: string };
  destination: { lat: number; lng: number; address?: string };
  womenSafetyMode?: boolean;
  accessibilityMode?: AccessibilityMode;
  maxWalkingMeters?: number;
  language?: string;
}

@Injectable()
export class RoutesService {
  private readonly logger = new Logger(RoutesService.name);

  // CO2 factors in grams per km (IPCC / India transport averages)
  private readonly CO2_FACTORS: Record<TransportMode, number> = {
    [TransportMode.METRO]: 22,
    [TransportMode.LOCAL_TRAIN]: 18,
    [TransportMode.BUS]: 68,
    [TransportMode.CAB]: 192,
    [TransportMode.AUTO_RICKSHAW]: 85,
    [TransportMode.WALKING]: 0,
    [TransportMode.CYCLING]: 0,
    [TransportMode.FERRY]: 115,
    [TransportMode.BIKE_TAXI]: 48,
  };

  private readonly SPEED_MPS: Record<TransportMode, number> = {
    [TransportMode.METRO]: 10,      // ~36 km/h avg with stops
    [TransportMode.LOCAL_TRAIN]: 9, // ~32 km/h avg
    [TransportMode.BUS]: 4.5,       // ~16 km/h in Indian traffic
    [TransportMode.CAB]: 6,         // ~22 km/h
    [TransportMode.AUTO_RICKSHAW]: 5,
    [TransportMode.WALKING]: 1.2,
    [TransportMode.CYCLING]: 3.5,
    [TransportMode.FERRY]: 5,
    [TransportMode.BIKE_TAXI]: 6.5,
  };

  constructor(
    @InjectRepository(Route) private routeRepo: Repository<Route>,
    private httpService: HttpService,
    private configService: ConfigService,
    @Inject(CACHE_MANAGER) private cache: Cache,
  ) {}

  async planRoute(dto: PlanRouteDto, userId?: string): Promise<Route[]> {
    const cacheKey = this.buildCacheKey(dto);
    const cached = await this.cache.get<Route[]>(cacheKey);
    if (cached) {
      return cached.map((r) => ({ ...r, isCached: true }));
    }

    const [orsRoute, nearbyTransit] = await Promise.all([
      this.fetchOrsRoute(dto.origin, dto.destination),
      this.findNearbyTransitOptions(dto.origin, dto.destination, dto),
    ]);

    const routes = await this.buildRouteOptions(dto, orsRoute, nearbyTransit);

    // Save to cache (30 min TTL)
    await this.cache.set(cacheKey, routes, 1800);

    // Persist for history if user is logged in
    if (userId) {
      await this.persistRouteHistory(routes, userId);
    }

    return routes;
  }

  async getRecentRoutes(userId: string, limit = 10): Promise<Route[]> {
    return this.routeRepo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }

  async getFavorites(userId: string): Promise<Route[]> {
    return this.routeRepo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
  }

  // ── Core route builder ───────────────────────────────────────────────────────

  private async buildRouteOptions(
    dto: PlanRouteDto,
    orsRoute: any,
    nearbyTransit: any,
  ): Promise<Route[]> {
    const directDistanceKm = this.haversineKm(dto.origin, dto.destination);
    const cabCo2 = directDistanceKm * this.CO2_FACTORS[TransportMode.CAB];

    const routeBuilders = [
      () => this.buildFastestRoute(dto, directDistanceKm, orsRoute),
      () => this.buildCheapestRoute(dto, directDistanceKm, nearbyTransit),
      () => this.buildGreenestRoute(dto, directDistanceKm, nearbyTransit),
      () => this.buildSafestRoute(dto, directDistanceKm, nearbyTransit),
      () => this.buildComfortableRoute(dto, directDistanceKm, nearbyTransit),
    ];

    const routes = await Promise.all(routeBuilders.map((fn) => fn()));
    return routes.map((r) => ({ ...r, metadata: { co2SavedVsCab: cabCo2 - r.co2Grams } }));
  }

  private buildFastestRoute(dto: PlanRouteDto, distKm: number, ors: any): Route {
    // Cab is fastest for most Indian urban trips
    const durationSec = Math.round((distKm / (this.SPEED_MPS[TransportMode.CAB] * 3.6)) * 3600);
    const fare = this.calcCabFare(distKm);
    const co2 = distKm * this.CO2_FACTORS[TransportMode.CAB];

    return this.routeRepo.create({
      category: RouteCategory.FASTEST,
      origin: dto.origin,
      destination: dto.destination,
      totalDurationSeconds: durationSec,
      totalDistanceMeters: distKm * 1000,
      fareEstimateMin: fare.min,
      fareEstimateMax: fare.max,
      co2Grams: co2,
      safetyScore: dto.womenSafetyMode ? 90 : 75,
      safetyLevel: SafetyLevel.SAFE,
      comfortScore: 80,
      accessibilityScore: 70,
      ecoRating: this.calcEcoRating(co2, distKm),
      transferCount: 0,
      segments: [
        {
          mode: TransportMode.CAB,
          fromPoint: { lat: dto.origin.lat, lng: dto.origin.lng, name: dto.origin.address || 'Origin' },
          toPoint: { lat: dto.destination.lat, lng: dto.destination.lng, name: dto.destination.address || 'Destination' },
          distanceMeters: distKm * 1000,
          durationSeconds: durationSec,
          fareMin: fare.min,
          fareMax: fare.max,
          co2Grams: co2,
          transitDetails: { provider: 'Cab (Ola/Uber)', surge: this.getSurgeRisk(distKm) },
          order: 1,
        },
      ],
    });
  }

  private buildCheapestRoute(dto: PlanRouteDto, distKm: number, transit: any): Route {
    // Metro + Bus combo when available, otherwise bus
    const busWalkDistance = Math.min(800, distKm * 0.1 * 1000);
    const busDuration = Math.round((distKm / (this.SPEED_MPS[TransportMode.BUS] * 3.6)) * 3600);
    const walkDuration = Math.round((busWalkDistance / this.SPEED_MPS[TransportMode.WALKING]) * 2); // both ends
    const totalDuration = busDuration + walkDuration + 120; // 2 min wait
    const busFare = distKm < 5 ? 10 : distKm < 15 ? 25 : 40;
    const co2 = distKm * this.CO2_FACTORS[TransportMode.BUS];

    return this.routeRepo.create({
      category: RouteCategory.CHEAPEST,
      origin: dto.origin,
      destination: dto.destination,
      totalDurationSeconds: totalDuration,
      totalDistanceMeters: distKm * 1000,
      fareEstimateMin: busFare,
      fareEstimateMax: busFare + 5,
      co2Grams: co2,
      safetyScore: 65,
      safetyLevel: SafetyLevel.MODERATE,
      comfortScore: 50,
      accessibilityScore: dto.accessibilityMode === AccessibilityMode.WHEELCHAIR ? 40 : 60,
      ecoRating: this.calcEcoRating(co2, distKm),
      transferCount: 1,
      segments: [
        {
          mode: TransportMode.WALKING,
          fromPoint: { lat: dto.origin.lat, lng: dto.origin.lng, name: 'Origin' },
          toPoint: { lat: dto.origin.lat + 0.003, lng: dto.origin.lng + 0.002, name: 'Nearest Bus Stop' },
          distanceMeters: busWalkDistance,
          durationSeconds: Math.round(busWalkDistance / this.SPEED_MPS[TransportMode.WALKING]),
          fareMin: 0, fareMax: 0, co2Grams: 0, order: 1,
        },
        {
          mode: TransportMode.BUS,
          fromPoint: { lat: dto.origin.lat + 0.003, lng: dto.origin.lng + 0.002, name: 'Bus Stop' },
          toPoint: { lat: dto.destination.lat, lng: dto.destination.lng, name: 'Destination Stop' },
          distanceMeters: distKm * 1000,
          durationSeconds: busDuration,
          fareMin: busFare, fareMax: busFare + 5, co2Grams: co2,
          transitDetails: {
            routeNumber: this.estimateBusNumber(dto.origin, dto.destination),
            frequency: '10-15 mins',
          },
          order: 2,
        },
      ],
    });
  }

  private buildGreenestRoute(dto: PlanRouteDto, distKm: number, transit: any): Route {
    // Metro > Train > Bus > Walk. Walking if < 2km.
    const isWalkable = distKm <= 2;
    const mode = isWalkable ? TransportMode.WALKING : distKm <= 20 ? TransportMode.METRO : TransportMode.LOCAL_TRAIN;
    const speed = this.SPEED_MPS[mode];
    const duration = Math.round((distKm / (speed * 3.6)) * 3600);
    const co2 = distKm * this.CO2_FACTORS[mode];
    const fare = isWalkable ? 0 : mode === TransportMode.METRO ? Math.max(10, Math.min(60, distKm * 2.5)) : Math.max(5, distKm * 1.2);

    return this.routeRepo.create({
      category: RouteCategory.GREENEST,
      origin: dto.origin,
      destination: dto.destination,
      totalDurationSeconds: duration + (isWalkable ? 0 : 600),
      totalDistanceMeters: distKm * 1000,
      fareEstimateMin: fare,
      fareEstimateMax: fare * 1.1,
      co2Grams: co2,
      safetyScore: 80,
      safetyLevel: SafetyLevel.SAFE,
      comfortScore: 70,
      accessibilityScore: mode === TransportMode.METRO ? 75 : 60,
      ecoRating: this.calcEcoRating(co2, distKm),
      transferCount: isWalkable ? 0 : 1,
      segments: [
        {
          mode,
          fromPoint: { lat: dto.origin.lat, lng: dto.origin.lng, name: 'Origin' },
          toPoint: { lat: dto.destination.lat, lng: dto.destination.lng, name: 'Destination' },
          distanceMeters: distKm * 1000,
          durationSeconds: duration,
          fareMin: fare, fareMax: fare * 1.1, co2Grams: co2,
          transitDetails: { ecoSaving: `Saves ${((this.CO2_FACTORS[TransportMode.CAB] - this.CO2_FACTORS[mode]) * distKm).toFixed(0)}g CO₂ vs cab` },
          order: 1,
        },
      ],
    });
  }

  private buildSafestRoute(dto: PlanRouteDto, distKm: number, transit: any): Route {
    // Metro + verified cab for last-mile. Highest safety score.
    const metroDist = distKm * 0.7;
    const cabDist = distKm * 0.3;
    const metroDuration = Math.round((metroDist / (this.SPEED_MPS[TransportMode.METRO] * 3.6)) * 3600);
    const cabDuration = Math.round((cabDist / (this.SPEED_MPS[TransportMode.CAB] * 3.6)) * 3600);
    const metroFare = Math.max(10, Math.min(60, metroDist * 2.5));
    const cabFare = this.calcCabFare(cabDist);
    const co2 = metroDist * this.CO2_FACTORS[TransportMode.METRO] + cabDist * this.CO2_FACTORS[TransportMode.CAB];

    return this.routeRepo.create({
      category: RouteCategory.SAFEST,
      origin: dto.origin,
      destination: dto.destination,
      totalDurationSeconds: metroDuration + cabDuration + 300,
      totalDistanceMeters: distKm * 1000,
      fareEstimateMin: metroFare + cabFare.min,
      fareEstimateMax: metroFare + cabFare.max,
      co2Grams: co2,
      safetyScore: dto.womenSafetyMode ? 97 : 92,
      safetyLevel: SafetyLevel.VERY_SAFE,
      comfortScore: 85,
      accessibilityScore: 80,
      ecoRating: this.calcEcoRating(co2, distKm),
      transferCount: 1,
      segments: [
        {
          mode: TransportMode.METRO,
          fromPoint: { lat: dto.origin.lat, lng: dto.origin.lng, name: 'Origin Metro Station' },
          toPoint: { lat: dto.destination.lat - 0.02, lng: dto.destination.lng - 0.02, name: 'Nearest Metro Station' },
          distanceMeters: metroDist * 1000,
          durationSeconds: metroDuration,
          fareMin: metroFare, fareMax: metroFare, co2Grams: metroDist * this.CO2_FACTORS[TransportMode.METRO],
          transitDetails: { platform: 'Platform 1', nextArrival: '3 mins', wellLit: true, cctv: true },
          order: 1,
        },
        {
          mode: TransportMode.CAB,
          fromPoint: { lat: dto.destination.lat - 0.02, lng: dto.destination.lng - 0.02, name: 'Metro Exit' },
          toPoint: { lat: dto.destination.lat, lng: dto.destination.lng, name: 'Destination' },
          distanceMeters: cabDist * 1000,
          durationSeconds: cabDuration,
          fareMin: cabFare.min, fareMax: cabFare.max, co2Grams: cabDist * this.CO2_FACTORS[TransportMode.CAB],
          transitDetails: { driverRatingMin: 4.5, verifiedOnly: dto.womenSafetyMode },
          order: 2,
        },
      ],
    });
  }

  private buildComfortableRoute(dto: PlanRouteDto, distKm: number, transit: any): Route {
    const durationSec = Math.round((distKm / (this.SPEED_MPS[TransportMode.CAB] * 3.6)) * 3600);
    const fare = this.calcCabFare(distKm, 1.2); // Premium cab
    const co2 = distKm * this.CO2_FACTORS[TransportMode.CAB];

    return this.routeRepo.create({
      category: RouteCategory.MOST_COMFORTABLE,
      origin: dto.origin,
      destination: dto.destination,
      totalDurationSeconds: durationSec,
      totalDistanceMeters: distKm * 1000,
      fareEstimateMin: fare.min,
      fareEstimateMax: fare.max,
      co2Grams: co2,
      safetyScore: 85,
      safetyLevel: SafetyLevel.SAFE,
      comfortScore: 95,
      accessibilityScore: dto.accessibilityMode ? 90 : 75,
      ecoRating: this.calcEcoRating(co2, distKm),
      transferCount: 0,
      segments: [
        {
          mode: TransportMode.CAB,
          fromPoint: { lat: dto.origin.lat, lng: dto.origin.lng, name: 'Pickup' },
          toPoint: { lat: dto.destination.lat, lng: dto.destination.lng, name: 'Drop' },
          distanceMeters: distKm * 1000,
          durationSeconds: durationSec,
          fareMin: fare.min, fareMax: fare.max, co2Grams: co2,
          transitDetails: {
            vehicleType: 'Sedan / SUV',
            acAvailable: true,
            driverRatingMin: 4.0,
            accessibility: dto.accessibilityMode === AccessibilityMode.WHEELCHAIR,
          },
          order: 1,
        },
      ],
    });
  }

  // ── External API calls ──────────────────────────────────────────────────────

  private async fetchOrsRoute(origin: any, destination: any): Promise<any> {
    try {
      const apiKey = this.configService.get('ORS_API_KEY');
      if (!apiKey) return null;

      const response = await firstValueFrom(
        this.httpService.post(
          'https://api.openrouteservice.org/v2/directions/driving-car/json',
          {
            coordinates: [[origin.lng, origin.lat], [destination.lng, destination.lat]],
          },
          { headers: { Authorization: apiKey } },
        ),
      );
      return response.data;
    } catch (err) {
      this.logger.warn(`ORS API error: ${err.message}`);
      return null;
    }
  }

  private async findNearbyTransitOptions(origin: any, destination: any, dto: any): Promise<any> {
    // In production: query PostGIS for nearby transit_stops within radius
    // Here we return a structured placeholder that real GTFS data would fill
    return {
      nearbyMetroStations: [],
      nearbyBusStops: [],
      nearbyTrainStations: [],
    };
  }

  // ── Utility helpers ─────────────────────────────────────────────────────────

  private haversineKm(p1: { lat: number; lng: number }, p2: { lat: number; lng: number }): number {
    const R = 6371;
    const dLat = ((p2.lat - p1.lat) * Math.PI) / 180;
    const dLng = ((p2.lng - p1.lng) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((p1.lat * Math.PI) / 180) *
        Math.cos((p2.lat * Math.PI) / 180) *
        Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  private calcCabFare(distKm: number, multiplier = 1): { min: number; max: number } {
    const base = 30;
    const perKm = 12;
    const fare = Math.round((base + distKm * perKm) * multiplier);
    return { min: Math.max(30, fare - 10), max: fare + 20 };
  }

  private calcEcoRating(co2Grams: number, distKm: number): EcoRating {
    const gPerKm = co2Grams / Math.max(1, distKm);
    if (gPerKm < 5) return EcoRating.A_PLUS;
    if (gPerKm < 25) return EcoRating.A;
    if (gPerKm < 50) return EcoRating.B;
    if (gPerKm < 100) return EcoRating.C;
    if (gPerKm < 150) return EcoRating.D;
    return EcoRating.F;
  }

  private getSurgeRisk(distKm: number): string {
    const hour = new Date().getHours();
    if ((hour >= 8 && hour <= 10) || (hour >= 17 && hour <= 20)) return 'HIGH';
    if ((hour >= 7 && hour <= 12) || (hour >= 16 && hour <= 22)) return 'MEDIUM';
    return 'LOW';
  }

  private estimateBusNumber(origin: any, dest: any): string {
    const hash = Math.abs(
      Math.round(origin.lat * 100 + dest.lat * 10 + dest.lng * 5),
    );
    return `${hash % 300 + 1}`;
  }

  private buildCacheKey(dto: PlanRouteDto): string {
    const str = JSON.stringify({
      o: `${dto.origin.lat.toFixed(3)},${dto.origin.lng.toFixed(3)}`,
      d: `${dto.destination.lat.toFixed(3)},${dto.destination.lng.toFixed(3)}`,
      w: dto.womenSafetyMode,
      a: dto.accessibilityMode,
      m: dto.maxWalkingMeters,
    });
    return `routes:${crypto.createHash('sha256').update(str).digest('hex').slice(0, 16)}`;
  }

  private async persistRouteHistory(routes: Route[], userId: string): Promise<void> {
    try {
      const entities = routes.map((r) => ({ ...r, userId }));
      await this.routeRepo.save(entities);
    } catch (err) {
      this.logger.warn(`Failed to persist route history: ${err.message}`);
    }
  }
}
