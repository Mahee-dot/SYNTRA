/**
 * Integration Tests — Route Planning API
 */

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../../src/app.module';

const MUMBAI_CST = { lat: 18.9398, lng: 72.8354, address: 'CST, Mumbai' };
const MUMBAI_BANDRA = { lat: 19.0596, lng: 72.8295, address: 'Bandra, Mumbai' };

describe('Routes API (integration)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /api/v1/routes/plan', () => {
    it('should return 5 route options for valid input', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/routes/plan')
        .send({ origin: MUMBAI_CST, destination: MUMBAI_BANDRA })
        .expect(200);

      expect(res.body.data).toHaveLength(5);
    });

    it('each route should have required fields', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/routes/plan')
        .send({ origin: MUMBAI_CST, destination: MUMBAI_BANDRA })
        .expect(200);

      res.body.data.forEach((route: any) => {
        expect(route).toHaveProperty('category');
        expect(route).toHaveProperty('totalDurationSeconds');
        expect(route).toHaveProperty('fareEstimateMin');
        expect(route).toHaveProperty('fareEstimateMax');
        expect(route).toHaveProperty('co2Grams');
        expect(route).toHaveProperty('safetyScore');
        expect(route).toHaveProperty('segments');
        expect(Array.isArray(route.segments)).toBe(true);
      });
    });

    it('should return 400 for missing destination', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/routes/plan')
        .send({ origin: MUMBAI_CST })
        .expect(400);
    });

    it('should return 400 for invalid coordinates', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/routes/plan')
        .send({ origin: { lat: 999, lng: 999 }, destination: MUMBAI_BANDRA })
        .expect(400);
    });

    it('greenest route should have lower CO₂ than fastest route', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/routes/plan')
        .send({ origin: MUMBAI_CST, destination: MUMBAI_BANDRA })
        .expect(200);

      const greenest = res.body.data.find((r: any) => r.category === 'greenest');
      const fastest = res.body.data.find((r: any) => r.category === 'fastest');
      expect(greenest.co2Grams).toBeLessThanOrEqual(fastest.co2Grams);
    });
  });
});
