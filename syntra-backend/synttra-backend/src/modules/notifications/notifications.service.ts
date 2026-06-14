import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';
import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, Index } from 'typeorm';
import { NotificationType, NotificationChannel } from '../../common/enums';

@Entity('notifications')
@Index(['userId', 'createdAt'])
export class Notification {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() userId: string;
  @Column({ type: 'enum', enum: NotificationType }) type: NotificationType;
  @Column({ type: 'enum', enum: NotificationChannel }) channel: NotificationChannel;
  @Column() title: string;
  @Column({ type: 'text' }) body: string;
  @Column({ type: 'jsonb', nullable: true }) data: Record<string, any>;
  @Column({ default: false }) isRead: boolean;
  @Column({ nullable: true }) readAt: Date;
  @Column({ nullable: true }) sentAt: Date;
  @Column({ default: false }) sent: boolean;
  @CreateDateColumn() createdAt: Date;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectRepository(Notification) private notifRepo: Repository<Notification>,
    @InjectQueue('notifications') private notifQueue: Queue,
  ) {}

  // ── Event Listeners ─────────────────────────────────────────────────────────

  @OnEvent('eta.significant_change')
  async onEtaChange(payload: { journeyId: string; delay: number }) {
    this.logger.log(`ETA change event: journey ${payload.journeyId}, delay ${payload.delay}s`);
    // In production: look up userId from active journey, then push notification
  }

  @OnEvent('safety.sos.triggered')
  async onSosTrigger(payload: {
    sosEventId: string; userId: string; lat: number; lng: number;
    contacts: Array<{ name: string; phone: string }>;
  }) {
    // Queue urgent SMS to each emergency contact
    for (const contact of payload.contacts) {
      await this.notifQueue.add(
        'send-sos-sms',
        { contact, userId: payload.userId, lat: payload.lat, lng: payload.lng },
        { priority: 1 }, // Highest priority
      );
    }
    this.logger.warn(`SOS queued for ${payload.contacts.length} contacts`);
  }

  @OnEvent('safety.journey.shared')
  async onJourneyShare(payload: { journeyId: string; userId: string; shareUrl: string }) {
    await this.sendInApp(payload.userId, {
      type: NotificationType.JOURNEY_SHARE,
      title: 'Journey Share Active',
      body: `Your live location is being shared`,
      data: { shareUrl: payload.shareUrl },
    });
  }

  // ── Core Methods ─────────────────────────────────────────────────────────────

  async sendPush(
    userId: string,
    fcmToken: string,
    payload: { title: string; body: string; data?: Record<string, any> },
    type: NotificationType = NotificationType.SYSTEM,
  ) {
    // Queue FCM push
    await this.notifQueue.add('fcm-push', { fcmToken, ...payload });

    return this.notifRepo.save(
      this.notifRepo.create({
        userId, type, channel: NotificationChannel.PUSH,
        title: payload.title, body: payload.body, data: payload.data,
      }),
    );
  }

  async sendInApp(
    userId: string,
    payload: { type: NotificationType; title: string; body: string; data?: Record<string, any> },
  ) {
    return this.notifRepo.save(
      this.notifRepo.create({
        userId, type: payload.type, channel: NotificationChannel.IN_APP,
        title: payload.title, body: payload.body, data: payload.data,
        sent: true, sentAt: new Date(),
      }),
    );
  }

  async getUserNotifications(userId: string, unreadOnly = false, limit = 50) {
    const qb = this.notifRepo
      .createQueryBuilder('n')
      .where('n.userId = :userId', { userId })
      .orderBy('n.createdAt', 'DESC')
      .take(limit);

    if (unreadOnly) qb.andWhere('n.isRead = false');
    return qb.getMany();
  }

  async markAsRead(userId: string, notificationId: string): Promise<void> {
    await this.notifRepo.update(
      { id: notificationId, userId },
      { isRead: true, readAt: new Date() },
    );
  }

  async markAllRead(userId: string): Promise<void> {
    await this.notifRepo.update({ userId, isRead: false }, { isRead: true, readAt: new Date() });
  }

  async getUnreadCount(userId: string): Promise<number> {
    return this.notifRepo.count({ where: { userId, isRead: false } });
  }

  async broadcastDelay(
    affectedUserIds: string[],
    routeInfo: { line: string; delayMinutes: number; reason?: string },
  ) {
    const notifications = affectedUserIds.map((userId) =>
      this.notifRepo.create({
        userId, type: NotificationType.DELAY_ALERT,
        channel: NotificationChannel.IN_APP,
        title: `${routeInfo.line} Delayed`,
        body: `Delay of ${routeInfo.delayMinutes} min${routeInfo.reason ? `: ${routeInfo.reason}` : ''}`,
        data: routeInfo,
      }),
    );
    await this.notifRepo.save(notifications);
  }
}
