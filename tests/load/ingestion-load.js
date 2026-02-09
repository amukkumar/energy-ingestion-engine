import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate } from 'k6/metrics';

// Custom metrics
const errorRate = new Rate('errors');

// Test configuration
export const options = {
    stages: [
        { duration: '30s', target: 50 },   // Ramp up to 50 users
        { duration: '1m', target: 100 },   // Ramp up to 100 users
        { duration: '2m', target: 100 },   // Stay at 100 users
        { duration: '30s', target: 200 },  // Spike to 200 users
        { duration: '1m', target: 200 },   // Stay at 200 users
        { duration: '30s', target: 0 },    // Ramp down to 0 users
    ],
    thresholds: {
        http_req_duration: ['p(95)<100'], // 95% of requests must complete below 100ms
        http_req_failed: ['rate<0.01'],   // Error rate must be less than 1%
        errors: ['rate<0.01'],
    },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

// Generate random meter data
function generateMeterData() {
    const meterId = `METER-${String(Math.floor(Math.random() * 10000)).padStart(4, '0')}`;
    return {
        meterId,
        kwhConsumedAc: Math.random() * 50 + 20,
        voltage: Math.random() * 10 + 235,
        timestamp: new Date().toISOString(),
    };
}

// Generate random vehicle data
function generateVehicleData() {
    const vehicleId = `EV-${String(Math.floor(Math.random() * 10000)).padStart(4, '0')}`;
    return {
        vehicleId,
        soc: Math.random() * 40 + 60,
        kwhDeliveredDc: Math.random() * 30 + 20,
        batteryTemp: Math.random() * 10 + 25,
        timestamp: new Date().toISOString(),
    };
}

export default function () {
    // Test single meter ingestion
    const meterPayload = JSON.stringify(generateMeterData());
    const meterRes = http.post(`${BASE_URL}/v1/ingest/meter`, meterPayload, {
        headers: { 'Content-Type': 'application/json' },
    });

    check(meterRes, {
        'meter ingestion status is 201': (r) => r.status === 201,
        'meter ingestion response time < 50ms': (r) => r.timings.duration < 50,
        'meter ingestion successful': (r) => JSON.parse(r.body).success === true,
    }) || errorRate.add(1);

    sleep(0.1);

    // Test single vehicle ingestion
    const vehiclePayload = JSON.stringify(generateVehicleData());
    const vehicleRes = http.post(`${BASE_URL}/v1/ingest/vehicle`, vehiclePayload, {
        headers: { 'Content-Type': 'application/json' },
    });

    check(vehicleRes, {
        'vehicle ingestion status is 201': (r) => r.status === 201,
        'vehicle ingestion response time < 50ms': (r) => r.timings.duration < 50,
        'vehicle ingestion successful': (r) => JSON.parse(r.body).success === true,
    }) || errorRate.add(1);

    sleep(0.1);
}

// Test batch ingestion separately
export function batchTest() {
    const batchSize = 100;
    const meterBatch = {
        readings: Array.from({ length: batchSize }, () => generateMeterData()),
    };

    const batchRes = http.post(
        `${BASE_URL}/v1/ingest/meter/batch`,
        JSON.stringify(meterBatch),
        {
            headers: { 'Content-Type': 'application/json' },
        },
    );

    check(batchRes, {
        'batch ingestion status is 201': (r) => r.status === 201,
        'batch ingestion response time < 500ms': (r) => r.timings.duration < 500,
        'batch ingestion successful': (r) => JSON.parse(r.body).success === true,
        'all records processed': (r) => JSON.parse(r.body).totalRecords === batchSize,
    }) || errorRate.add(1);
}
