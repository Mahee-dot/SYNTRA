import { Processor, Process } from '@nestjs/bull';
import { Job } from 'bull';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Processor('notifications')
export class NotificationsProcessor {
  private readonly logger = new Logger(NotificationsProcessor.name);

  constructor(private configService: ConfigService) {}

  @Process('fcm-push')
  async handleFcmPush(job: Job<{ fcmToken: string; title: string; body: string; data?: any }>) {
    this.logger.log(`Sending FCM push to token: ${job.data.fcmToken?.slice(0, 20)}...`);
    // In production: use firebase-admin SDK
    // const admin = require('firebase-admin');
    // await admin.messaging().send({ token, notification: { title, body }, data });
    this.logger.debug(`FCM push job ${job.id} processed`);
  }

  @Process('send-otp-sms')
  async handleOtpSms(job: Job<{ phone: string; otp: string }>) {
    this.logger.log(`Sending OTP SMS to ${job.data.phone}`);
    // In production: use Twilio
    // const client = require('twilio')(accountSid, authToken);
    // await client.messages.create({ body: `Your Omnira OTP: ${otp}`, from, to: phone });
    this.logger.debug(`OTP SMS job ${job.id} processed`);
  }

  @Process('send-sos-sms')
  async handleSosSms(
    job: Job<{ contact: { name: string; phone: string }; userId: string; lat: number; lng: number }>,
  ) {
    const { contact, lat, lng } = job.data;
    const mapsUrl = `https://maps.google.com/?q=${lat},${lng}`;
    this.logger.warn(`URGENT: Sending SOS SMS to ${contact.name} (${contact.phone})`);
    // Message: "EMERGENCY ALERT: Someone has triggered an SOS. Last known location: {mapsUrl}"
    this.logger.debug(`SOS SMS job ${job.id} processed — location: ${mapsUrl}`);
  }

  @Process('welcome-email')
  async handleWelcomeEmail(job: Job<{ userId: string; email: string }>) {
    this.logger.log(`Sending welcome email to ${job.data.email}`);
    // In production: use nodemailer or SES
    this.logger.debug(`Welcome email job ${job.id} processed`);
  }

  @Process('delay-alert')
  async handleDelayAlert(job: Job<{ fcmToken: string; line: string; delayMinutes: number }>) {
    this.logger.log(`Sending delay alert for line ${job.data.line}, delay: ${job.data.delayMinutes}min`);
    this.logger.debug(`Delay alert job ${job.id} processed`);
  }
}
