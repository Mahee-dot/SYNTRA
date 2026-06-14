// carbon.service.ts
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';
import { TransportMode, EcoRating } from '../../common/enums';

@Entity('carbon_logs')
export class CarbonLog {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() userId: string;
  @Column({ nullable: true }) journeyId: string;
  @Column({ type: 'float' }) co2Grams: number;
  @Column({ type: 'float' }) co2Saved: number;
  @Column({ type: 'float' }) distanceKm: number;
  @Column({ type: 'enum', enum: TransportMode }) primaryMode: TransportMode;
  @Column({ type: 'enum', enum: EcoRating, nullable: true }) ecoRating: EcoRating;
  @CreateDateColumn() createdAt: Date;
}

export interface CarbonBreakdown {
  totalCo2Grams: number;
  co2SavedVsCab: number;
  co2SavedVsPrivateCar: number;
  ecoRating: EcoRating;
  equivalents: {
    treesNeeded: number;        // trees to offset in a year
    kmDrivenEquivalent: number; // km in a petrol car
    smartphoneCharges: number;
  };
  segments: Array<{ mode: TransportMode; co2Grams: number; distanceKm: number }>;
}

const CO2_FACTORS: Record<TransportMode, number> = {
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

const PRIVATE_CAR_CO2 = 192; // g/km India average
const CAB_CO2 = 192;

@Injectable()
export class CarbonService {
  constructor(@InjectRepository(CarbonLog) private logRepo: Repository<CarbonLog>) {}

  calculateBreakdown(
    segments: Array<{ mode: TransportMode; distanceKm: number }>,
  ): CarbonBreakdown {
    const segmentDetails = segments.map((s) => ({
      mode: s.mode,
      distanceKm: s.distanceKm,
      co2Grams: s.distanceKm * CO2_FACTORS[s.mode],
    }));

    const totalCo2 = segmentDetails.reduce((sum, s) => sum + s.co2Grams, 0);
    const totalDist = segments.reduce((sum, s) => sum + s.distanceKm, 0);
    const cabTotal = totalDist * CAB_CO2;
    const carTotal = totalDist * PRIVATE_CAR_CO2;

    return {
      totalCo2Grams: Math.round(totalCo2),
      co2SavedVsCab: Math.round(cabTotal - totalCo2),
      co2SavedVsPrivateCar: Math.round(carTotal - totalCo2),
      ecoRating: this.getEcoRating(totalCo2 / Math.max(1, totalDist)),
      equivalents: {
        treesNeeded: Math.round(totalCo2 / 21000), // 21kg/tree/year
        kmDrivenEquivalent: Math.round(totalCo2 / PRIVATE_CAR_CO2 * 10) / 10,
        smartphoneCharges: Math.round(totalCo2 / 8.22), // ~8.22g CO2 per smartphone charge
      },
      segments: segmentDetails,
    };
  }

  async logJourneyCarbonUsage(
    userId: string,
    journeyId: string,
    breakdown: CarbonBreakdown,
    primaryMode: TransportMode,
    distanceKm: number,
  ): Promise<void> {
    const log = this.logRepo.create({
      userId,
      journeyId,
      co2Grams: breakdown.totalCo2Grams,
      co2Saved: breakdown.co2SavedVsCab,
      distanceKm,
      primaryMode,
      ecoRating: breakdown.ecoRating,
    });
    await this.logRepo.save(log);
  }

  async getMonthlySummary(userId: string, year: number, month: number) {
    const start = new Date(year, month - 1, 1);
    const end = new Date(year, month, 1);

    const logs = await this.logRepo
      .createQueryBuilder('cl')
      .where('cl.userId = :userId', { userId })
      .andWhere('cl.createdAt >= :start', { start })
      .andWhere('cl.createdAt < :end', { end })
      .getMany();

    const totalCo2 = logs.reduce((s, l) => s + l.co2Grams, 0);
    const totalSaved = logs.reduce((s, l) => s + l.co2Saved, 0);
    const totalKm = logs.reduce((s, l) => s + l.distanceKm, 0);

    return {
      month, year,
      totalCo2Grams: Math.round(totalCo2),
      totalCo2Saved: Math.round(totalSaved),
      totalDistanceKm: Math.round(totalKm * 10) / 10,
      journeyCount: logs.length,
      averageCo2PerKm: totalKm ? Math.round(totalCo2 / totalKm) : 0,
      ecoScore: this.getEcoScore(totalSaved, totalKm),
    };
  }

  private getEcoRating(co2PerKm: number): EcoRating {
    if (co2PerKm < 5) return EcoRating.A_PLUS;
    if (co2PerKm < 25) return EcoRating.A;
    if (co2PerKm < 50) return EcoRating.B;
    if (co2PerKm < 100) return EcoRating.C;
    if (co2PerKm < 150) return EcoRating.D;
    return EcoRating.F;
  }

  private getEcoScore(savedGrams: number, km: number): number {
    // Gamified score 0-1000
    const base = Math.min(500, savedGrams / 100);
    const distBonus = Math.min(500, km * 2);
    return Math.round(base + distBonus);
  }
}
