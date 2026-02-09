import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';

describe('Energy Ingestion Engine (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();

    // Apply same validation pipe as main.ts
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: {
          enableImplicitConversion: true,
        },
      }),
    );

    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('Health Checks', () => {
    it('/health (GET) - should return system health', () => {
      return request(app.getHttpServer())
        .get('/health')
        .expect(200)
        .expect((res) => {
          expect(res.body.status).toBeDefined();
          expect(res.body.details).toBeDefined();
        });
    });

    it('/health/ready (GET) - should return readiness status', () => {
      return request(app.getHttpServer())
        .get('/health/ready')
        .expect(200);
    });

    it('/health/live (GET) - should return liveness status', () => {
      return request(app.getHttpServer())
        .get('/health/live')
        .expect(200);
    });
  });

  describe('Meter Ingestion', () => {
    const validMeterData = {
      meterId: 'METER-TEST-001',
      kwhConsumedAc: 45.5,
      voltage: 240.2,
      timestamp: new Date().toISOString(),
    };

    it('/v1/ingest/meter (POST) - should ingest valid meter data', () => {
      return request(app.getHttpServer())
        .post('/v1/ingest/meter')
        .send(validMeterData)
        .expect(201)
        .expect((res) => {
          expect(res.body.success).toBe(true);
          expect(res.body.deviceId).toBe('METER-TEST-001');
          expect(res.body.processedAt).toBeDefined();
        });
    });

    it('/v1/ingest/meter (POST) - should reject invalid data', () => {
      return request(app.getHttpServer())
        .post('/v1/ingest/meter')
        .send({
          meterId: 'METER-TEST-002',
          kwhConsumedAc: -10, // Invalid: negative value
          voltage: 240.2,
          timestamp: new Date().toISOString(),
        })
        .expect(400);
    });

    it('/v1/ingest/meter (POST) - should reject missing required fields', () => {
      return request(app.getHttpServer())
        .post('/v1/ingest/meter')
        .send({
          meterId: 'METER-TEST-003',
          voltage: 240.2,
          // Missing kwhConsumedAc and timestamp
        })
        .expect(400);
    });
  });

  describe('Vehicle Ingestion', () => {
    const validVehicleData = {
      vehicleId: 'EV-TEST-001',
      soc: 85.5,
      kwhDeliveredDc: 38.2,
      batteryTemp: 32.5,
      timestamp: new Date().toISOString(),
    };

    it('/v1/ingest/vehicle (POST) - should ingest valid vehicle data', () => {
      return request(app.getHttpServer())
        .post('/v1/ingest/vehicle')
        .send(validVehicleData)
        .expect(201)
        .expect((res) => {
          expect(res.body.success).toBe(true);
          expect(res.body.deviceId).toBe('EV-TEST-001');
        });
    });

    it('/v1/ingest/vehicle (POST) - should reject invalid SoC', () => {
      return request(app.getHttpServer())
        .post('/v1/ingest/vehicle')
        .send({
          ...validVehicleData,
          soc: 150, // Invalid: > 100
        })
        .expect(400);
    });
  });

  describe('Batch Ingestion', () => {
    it('/v1/ingest/meter/batch (POST) - should ingest batch of meter readings', () => {
      const batchData = {
        readings: [
          {
            meterId: 'METER-BATCH-001',
            kwhConsumedAc: 45.5,
            voltage: 240.2,
            timestamp: new Date().toISOString(),
          },
          {
            meterId: 'METER-BATCH-002',
            kwhConsumedAc: 52.3,
            voltage: 239.8,
            timestamp: new Date().toISOString(),
          },
        ],
      };

      return request(app.getHttpServer())
        .post('/v1/ingest/meter/batch')
        .send(batchData)
        .expect(201)
        .expect((res) => {
          expect(res.body.success).toBe(true);
          expect(res.body.totalRecords).toBe(2);
          expect(res.body.successCount).toBeGreaterThan(0);
          expect(res.body.processingTimeMs).toBeDefined();
        });
    });

    it('/v1/ingest/vehicle/batch (POST) - should ingest batch of vehicle readings', () => {
      const batchData = {
        readings: [
          {
            vehicleId: 'EV-BATCH-001',
            soc: 85.5,
            kwhDeliveredDc: 38.2,
            batteryTemp: 32.5,
            timestamp: new Date().toISOString(),
          },
          {
            vehicleId: 'EV-BATCH-002',
            soc: 72.3,
            kwhDeliveredDc: 44.1,
            batteryTemp: 31.8,
            timestamp: new Date().toISOString(),
          },
        ],
      };

      return request(app.getHttpServer())
        .post('/v1/ingest/vehicle/batch')
        .send(batchData)
        .expect(201)
        .expect((res) => {
          expect(res.body.totalRecords).toBe(2);
          expect(res.body.processingTimeMs).toBeDefined();
        });
    });

    it('/v1/ingest/meter/batch (POST) - should reject batch exceeding size limit', () => {
      const batchData = {
        readings: Array(1001).fill({
          meterId: 'METER-001',
          kwhConsumedAc: 45.5,
          voltage: 240.2,
          timestamp: new Date().toISOString(),
        }),
      };

      return request(app.getHttpServer())
        .post('/v1/ingest/meter/batch')
        .send(batchData)
        .expect(400);
    });
  });

  describe('Status Endpoints', () => {
    it('/v1/ingest/status/meters (GET) - should return meter statuses', () => {
      return request(app.getHttpServer())
        .get('/v1/ingest/status/meters')
        .expect(200)
        .expect((res) => {
          expect(Array.isArray(res.body)).toBe(true);
        });
    });

    it('/v1/ingest/status/vehicles (GET) - should return vehicle statuses', () => {
      return request(app.getHttpServer())
        .get('/v1/ingest/status/vehicles')
        .expect(200)
        .expect((res) => {
          expect(Array.isArray(res.body)).toBe(true);
        });
    });
  });

  describe('Analytics Endpoints', () => {
    it('/v1/analytics/efficiency/low (GET) - should return low efficiency vehicles', () => {
      return request(app.getHttpServer())
        .get('/v1/analytics/efficiency/low')
        .expect(200)
        .expect((res) => {
          expect(Array.isArray(res.body)).toBe(true);
        });
    });

    it('/v1/analytics/refresh (GET) - should refresh materialized view', () => {
      return request(app.getHttpServer())
        .get('/v1/analytics/refresh')
        .expect(200)
        .expect((res) => {
          expect(res.body.message).toBeDefined();
          expect(res.body.duration).toBeDefined();
        });
    });
  });
});
