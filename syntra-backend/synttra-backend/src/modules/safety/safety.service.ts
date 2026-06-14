import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  SosEvent, EmergencyContact, SafetyReport, SafetyZone,
} from './entities/safety.entity';
import { SafetyLevel } from '../../common/enums';

export interface SafetyScoreResult {
  score: number;
  level: SafetyLevel;
  factors: {
    lightingScore: number;
    crimeScore: number;
    populationScore: number;
    driverScore: number;
  };
  nearbyEmergencyServices: {
    policeStations: any[];
    hospitals: any[];
    fireStations: any[];
  };
}

@Injectable()
export class SafetyService {
  private readonly logger = new Logger(SafetyService.name);

  constructor(
    @InjectRepository(SosEvent) private sosRepo: Repository<SosEvent>,
    @InjectRepository(EmergencyContact) private contactRepo: Repository<EmergencyContact>,
    @InjectRepository(SafetyReport) private reportRepo: Repository<SafetyReport>,
    @InjectRepository(SafetyZone) private zoneRepo: Repository<SafetyZone>,
    private eventEmitter: EventEmitter2,
  ) {}

  // ── Safety Scoring ─────────────────────────────────────────────────────────

  async scoreRoute(
    waypoints: Array<{ lat: number; lng: number }>,
    womenSafetyMode: boolean,
    hour?: number,
  ): Promise<SafetyScoreResult> {
    const currentHour = hour ?? new Date().getHours();
    const isNight = currentHour < 6 || currentHour > 21;

    // Base scores — in production these come from PostGIS spatial queries
    const lightingScore = isNight ? 45 : 85;
    const crimeScore = 70; // Would query crime_incidents table with PostGIS
    const populationScore = isNight ? 40 : 80;
    const driverScore = 75; // Weighted avg of driver ratings on this route

    let composite = (lightingScore * 0.3 + crimeScore * 0.4 + populationScore * 0.2 + driverScore * 0.1);

    // Women safety boost — penalise isolated night routes more heavily
    if (womenSafetyMode && isNight) {
      composite = Math.max(0, composite - 15);
    }

    const level = this.scoreToLevel(composite);

    // Fetch nearby emergency services (PostGIS within 1km)
    const nearbyServices = await this.findNearbyEmergencyServices(
      waypoints[0]?.lat ?? 0,
      waypoints[0]?.lng ?? 0,
    );

    return {
      score: Math.round(composite),
      level,
      factors: { lightingScore, crimeScore, populationScore, driverScore },
      nearbyEmergencyServices: nearbyServices,
    };
  }

  private scoreToLevel(score: number): SafetyLevel {
    if (score >= 80) return SafetyLevel.VERY_SAFE;
    if (score >= 60) return SafetyLevel.SAFE;
    if (score >= 40) return SafetyLevel.MODERATE;
    return SafetyLevel.UNSAFE;
  }

  // ── SOS ──────────────────────────────────────────────────────────────────────

  async triggerSos(userId: string, lat: number, lng: number): Promise<SosEvent> {
    const event = this.sosRepo.create({
      userId,
      lat,
      lng,
      location: () => `ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)`,
    });
    const saved = await this.sosRepo.save(event);

    // Get emergency contacts
    const contacts = await this.contactRepo.find({ where: { userId, isActive: true } });

    // Emit event for notification service to handle
    this.eventEmitter.emit('safety.sos.triggered', {
      sosEventId: saved.id,
      userId,
      lat,
      lng,
      contacts: contacts.map((c) => ({ name: c.name, phone: c.phone })),
    });

    this.logger.warn(`SOS triggered for user ${userId} at (${lat}, ${lng})`);
    return saved;
  }

  async resolveSos(sosId: string, resolvedBy: string): Promise<SosEvent> {
    const event = await this.sosRepo.findOne({ where: { id: sosId } });
    if (!event) throw new NotFoundException('SOS event not found');

    event.resolved = true;
    event.resolvedAt = new Date();
    event.resolvedBy = resolvedBy;
    return this.sosRepo.save(event);
  }

  async getSosHistory(userId: string): Promise<SosEvent[]> {
    return this.sosRepo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: 20,
    });
  }

  // ── Emergency Contacts ────────────────────────────────────────────────────

  async addEmergencyContact(userId: string, data: {
    name: string; phone: string; relationship?: string;
  }): Promise<EmergencyContact> {
    const contact = this.contactRepo.create({ ...data, userId });
    return this.contactRepo.save(contact);
  }

  async getEmergencyContacts(userId: string): Promise<EmergencyContact[]> {
    return this.contactRepo.find({ where: { userId, isActive: true } });
  }

  async removeEmergencyContact(userId: string, contactId: string): Promise<void> {
    await this.contactRepo.update({ id: contactId, userId }, { isActive: false });
  }

  // ── Safety Reports ────────────────────────────────────────────────────────

  async submitReport(userId: string, data: {
    lat: number; lng: number; incidentType: string; description?: string;
  }): Promise<SafetyReport> {
    const report = this.reportRepo.create({
      reportedBy: userId,
      lat: data.lat,
      lng: data.lng,
      incidentType: data.incidentType,
      description: data.description,
      location: () => `ST_SetSRID(ST_MakePoint(${data.lng}, ${data.lat}), 4326)`,
    });
    const saved = await this.reportRepo.save(report);

    // Emit for admin review
    this.eventEmitter.emit('safety.report.submitted', { reportId: saved.id, userId });
    return saved;
  }

  // ── Journey Sharing ───────────────────────────────────────────────────────

  async generateShareToken(journeyId: string, userId: string): Promise<{ shareUrl: string; expiresAt: Date }> {
    const token = Buffer.from(`${journeyId}:${userId}:${Date.now()}`).toString('base64url');
    const expiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000); // 12h

    this.eventEmitter.emit('safety.journey.shared', { journeyId, userId, token, expiresAt });

    return {
      shareUrl: `${process.env.APP_URL || 'https://synttra.app'}/share/${token}`,
      expiresAt,
    };
  }

  // ── PostGIS Spatial Query ─────────────────────────────────────────────────

  private async findNearbyEmergencyServices(lat: number, lng: number) {
    // In production: ST_DWithin query on transit_stops / poi tables
    return {
      policeStations: [
        { name: 'Nearest Police Station', distance: 800, lat: lat + 0.005, lng: lng + 0.003 },
      ],
      hospitals: [
        { name: 'Nearest Hospital', distance: 1200, lat: lat - 0.006, lng: lng + 0.007 },
      ],
      fireStations: [],
    };
  }
}
