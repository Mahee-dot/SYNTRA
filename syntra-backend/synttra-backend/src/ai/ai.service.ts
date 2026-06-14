/**
 * AI Module — Architecture stubs ready for ML model integration
 *
 * Each service here is a pluggable interface. In production:
 * - Route Optimizer → Python microservice via gRPC / REST
 * - Safety Scorer   → TensorFlow Serving / MLflow endpoint
 * - ETA Predictor   → LSTM model hosted on Vertex AI / SageMaker
 * - Demand Forecast → Prophet model running on schedule
 * - Carbon Estimator → Rule-based + hybrid ML
 *
 * These stubs return deterministic rule-based outputs that can be swapped
 * with real model calls by updating the .predict() methods.
 */

import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { TransportMode, RouteCategory } from '../../common/enums';

// ── Route Optimizer ────────────────────────────────────────────────────────

export interface RouteOptimizationInput {
  originLat: number;
  originLng: number;
  destLat: number;
  destLng: number;
  userPreferences: {
    womenSafetyMode?: boolean;
    accessibilityMode?: string;
    maxWalkingMeters?: number;
    carbonConscious?: boolean;
  };
  departureTime?: Date;
}

export interface RankedRouteOutput {
  routeId: string;
  category: RouteCategory;
  score: number;
  explanation: string;
}

@Injectable()
export class RouteOptimizerService {
  private readonly logger = new Logger(RouteOptimizerService.name);

  constructor(
    private httpService: HttpService,
    private configService: ConfigService,
  ) {}

  async rankRoutes(input: RouteOptimizationInput, routes: any[]): Promise<RankedRouteOutput[]> {
    const aiEndpoint = this.configService.get('AI_ROUTE_OPTIMIZER_URL');

    if (aiEndpoint) {
      try {
        const response = await firstValueFrom(
          this.httpService.post(`${aiEndpoint}/v1/rank-routes`, { input, routes }),
        );
        return response.data;
      } catch (err) {
        this.logger.warn(`AI route optimizer unavailable, falling back to rule-based: ${err.message}`);
      }
    }

    // ── Rule-based fallback ──────────────────────────────────────────────────
    return routes.map((r, i) => ({
      routeId: r.id ?? `route-${i}`,
      category: r.category,
      score: this.ruleBasedScore(r, input),
      explanation: `Scored by rule-based engine (AI model not connected)`,
    }));
  }

  private ruleBasedScore(route: any, input: RouteOptimizationInput): number {
    let score = 50;
    if (input.userPreferences.carbonConscious) score += (100 - (route.co2Grams ?? 100)) * 0.3;
    if (input.userPreferences.womenSafetyMode) score += (route.safetyScore ?? 50) * 0.4;
    score += (100 - (route.totalDurationSeconds ?? 3600) / 60) * 0.2;
    return Math.max(0, Math.min(100, Math.round(score)));
  }
}

// ── Safety Scorer ──────────────────────────────────────────────────────────

export interface SafetyScoringInput {
  waypoints: Array<{ lat: number; lng: number }>;
  departureHour: number;
  womenSafetyMode: boolean;
  crimeData?: any[];
  lightingData?: any[];
}

@Injectable()
export class AiSafetyScorerService {
  private readonly logger = new Logger(AiSafetyScorerService.name);

  constructor(
    private httpService: HttpService,
    private configService: ConfigService,
  ) {}

  async scoreRoute(input: SafetyScoringInput): Promise<{ score: number; confidence: number }> {
    const aiEndpoint = this.configService.get('AI_SAFETY_SCORER_URL');

    if (aiEndpoint) {
      try {
        const response = await firstValueFrom(
          this.httpService.post(`${aiEndpoint}/v1/score-safety`, input),
        );
        return response.data;
      } catch (err) {
        this.logger.warn(`AI safety scorer unavailable: ${err.message}`);
      }
    }

    // Rule-based fallback
    const isNight = input.departureHour < 6 || input.departureHour > 21;
    const base = 70;
    const nightPenalty = isNight ? 15 : 0;
    const safetyPenalty = input.womenSafetyMode && isNight ? 10 : 0;
    const score = Math.max(10, base - nightPenalty - safetyPenalty);
    return { score, confidence: 0.6 };
  }
}

// ── ETA Predictor ──────────────────────────────────────────────────────────

export interface EtaPredictionInput {
  routeId: string;
  mode: TransportMode;
  baseSeconds: number;
  departureTime: Date;
  historicalDelay?: number;
}

@Injectable()
export class AiEtaPredictorService {
  private readonly logger = new Logger(AiEtaPredictorService.name);

  constructor(
    private httpService: HttpService,
    private configService: ConfigService,
  ) {}

  async predict(input: EtaPredictionInput): Promise<{ etaSeconds: number; confidenceLow: number; confidenceHigh: number }> {
    const aiEndpoint = this.configService.get('AI_ETA_PREDICTOR_URL');

    if (aiEndpoint) {
      try {
        const response = await firstValueFrom(
          this.httpService.post(`${aiEndpoint}/v1/predict-eta`, input),
        );
        return response.data;
      } catch (err) {
        this.logger.warn(`AI ETA predictor unavailable: ${err.message}`);
      }
    }

    const hour = input.departureTime.getHours();
    const trafficMultipliers: Record<number, number> = { 8: 1.8, 9: 2.0, 17: 1.9, 18: 2.2, 19: 1.8 };
    const mult = trafficMultipliers[hour] ?? 1.1;
    const eta = Math.round(input.baseSeconds * mult);
    return { etaSeconds: eta, confidenceLow: Math.round(eta * 0.85), confidenceHigh: Math.round(eta * 1.2) };
  }
}

// ── Demand Predictor ───────────────────────────────────────────────────────

@Injectable()
export class DemandPredictorService {
  private readonly logger = new Logger(DemandPredictorService.name);

  constructor(private configService: ConfigService) {}

  async predictDemand(lat: number, lng: number, targetTime: Date): Promise<{
    demandLevel: 'low' | 'medium' | 'high' | 'very_high';
    surgeMultiplier: number;
    waitTimeMinutes: number;
  }> {
    const hour = targetTime.getHours();
    const isPeak = (hour >= 8 && hour <= 10) || (hour >= 17 && hour <= 20);
    const isWeekend = targetTime.getDay() === 0 || targetTime.getDay() === 6;

    if (isPeak && !isWeekend) {
      return { demandLevel: 'very_high', surgeMultiplier: 1.5, waitTimeMinutes: 8 };
    } else if (isPeak) {
      return { demandLevel: 'high', surgeMultiplier: 1.2, waitTimeMinutes: 5 };
    }
    return { demandLevel: 'low', surgeMultiplier: 1.0, waitTimeMinutes: 2 };
  }
}

// ── Personalization Engine ─────────────────────────────────────────────────

@Injectable()
export class PersonalizationService {
  async getRecommendations(userId: string, recentRoutes: any[]): Promise<{
    suggestedRouteCategory: RouteCategory;
    insights: string[];
  }> {
    if (!recentRoutes.length) {
      return { suggestedRouteCategory: RouteCategory.FASTEST, insights: [] };
    }

    // Analyse past preferences
    const categoryCounts = recentRoutes.reduce((acc, r) => {
      acc[r.category] = (acc[r.category] ?? 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const topCategory = Object.entries(categoryCounts).sort(([, a], [, b]) => (b as number) - (a as number))[0]?.[0] as RouteCategory ?? RouteCategory.FASTEST;

    return {
      suggestedRouteCategory: topCategory,
      insights: [
        `You usually prefer ${topCategory} routes`,
        `You've saved an average of 120g CO₂ per trip this week`,
      ],
    };
  }
}
