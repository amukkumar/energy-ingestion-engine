import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate } from 'k6/metrics';

const errorRate = new Rate('errors');

export const options = {
    stages: [
        { duration: '30s', target: 20 },
        { duration: '1m', target: 50 },
        { duration: '1m', target: 50 },
        { duration: '30s', target: 0 },
    ],
    thresholds: {
        http_req_duration: ['p(95)<100'], // 95% of requests must complete below 100ms
        http_req_failed: ['rate<0.01'],
        errors: ['rate<0.01'],
    },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

// Sample vehicle IDs for testing
const vehicleIds = Array.from({ length: 100 }, (_, i) =>
    `EV-${String(i + 1).padStart(3, '0')}`
);

export default function () {
    // Test performance summary endpoint
    const vehicleId = vehicleIds[Math.floor(Math.random() * vehicleIds.length)];
    const perfRes = http.get(`${BASE_URL}/v1/analytics/performance/${vehicleId}?hours=24`);

    check(perfRes, {
        'performance query status is 200 or 404': (r) => r.status === 200 || r.status === 404,
        'performance query response time < 100ms': (r) => r.timings.duration < 100,
    }) || errorRate.add(1);

    sleep(0.5);

    // Test efficiency analysis endpoint
    const effRes = http.get(`${BASE_URL}/v1/analytics/efficiency/low?hours=24`);

    check(effRes, {
        'efficiency query status is 200': (r) => r.status === 200,
        'efficiency query response time < 100ms': (r) => r.timings.duration < 100,
        'efficiency query returns array': (r) => Array.isArray(JSON.parse(r.body)),
    }) || errorRate.add(1);

    sleep(0.5);

    // Test status endpoints
    const meterStatusRes = http.get(`${BASE_URL}/v1/ingest/status/meters`);

    check(meterStatusRes, {
        'meter status query < 10ms': (r) => r.timings.duration < 10,
        'meter status returns array': (r) => Array.isArray(JSON.parse(r.body)),
    }) || errorRate.add(1);

    sleep(0.3);
}
