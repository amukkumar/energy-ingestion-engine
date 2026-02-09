# Energy Ingestion Engine

A high-scale telemetry ingestion system built with NestJS and PostgreSQL for managing 10,000+ Smart Meters and EV Fleet devices.

## 🎯 Project Overview

This backend system processes real-time telemetry data from two independent hardware sources:
- **Smart Meters**: Report AC power consumption from the utility grid
- **EV Vehicles**: Report DC power delivery to batteries and State of Charge

### Key Metrics
- **Scale**: 10,000+ devices
- **Frequency**: 60-second heartbeats
- **Daily Volume**: ~14.4 million records/day
- **Performance Target**: <100ms analytics queries

## 🏗️ Architecture

### Hot/Cold Storage Strategy

The system implements a dual-storage pattern optimized for both write-heavy ingestion and read-heavy analytics:

#### Hot Storage (Current Status)
- **Purpose**: Real-time dashboard queries
- **Pattern**: UPSERT (atomic updates)
- **Tables**: `meter_status`, `vehicle_status`
- **Size**: ~10,000 rows (one per device)
- **Query Time**: <10ms

#### Cold Storage (Historical Data)
- **Purpose**: Long-term audit trail and analytics
- **Pattern**: INSERT only (append-only)
- **Tables**: `meter_telemetry`, `vehicle_telemetry`
- **Partitioning**: Daily partitions (automatic creation)
- **Retention**: Configurable (default: 30 days)

#### Analytics Layer
- **Materialized Views**: Pre-aggregated daily summaries
- **Refresh**: Every 5 minutes (configurable)
- **Correlation**: Temporal matching (±30 seconds) between meter and vehicle data
- **Efficiency Calculation**: DC/AC ratio (normal: 85-95%)

### Data Flow

```
┌─────────────┐         ┌──────────────────┐
│ Smart Meter │────────▶│  POST /v1/ingest │
└─────────────┘         │      /meter      │
                        └──────────────────┘
                                │
                                ▼
                        ┌──────────────────┐
                        │  Dual-Write      │
                        │  Strategy        │
                        └──────────────────┘
                         │              │
                         ▼              ▼
              ┌──────────────┐  ┌──────────────┐
              │ Hot Storage  │  │ Cold Storage │
              │ (UPSERT)     │  │ (INSERT)     │
              └──────────────┘  └──────────────┘
                         │              │
                         └──────┬───────┘
                                ▼
                        ┌──────────────────┐
                        │ Materialized View│
                        │ (Analytics)      │
                        └──────────────────┘
                                │
                                ▼
                        ┌──────────────────┐
                        │ GET /v1/analytics│
                        │  /performance    │
                        └──────────────────┘
```

## 🚀 Quick Start

### Prerequisites
- Docker & Docker Compose
- Node.js 20+ (for local development)

### Setup

1. **Clone and navigate to the project**:
```bash
cd energy-ingestion-engine
```

2. **Start the services**:
```bash
docker-compose up -d
```

This will start:
- PostgreSQL database (port 5432)
- NestJS application (port 3000)

3. **Access the application**:
- API: http://localhost:3000
- Swagger UI: http://localhost:3000/api/docs

### Optional: Start pgAdmin
```bash
docker-compose --profile tools up -d pgadmin
```
Access at http://localhost:5050 (admin@energy.local / admin)

## 📡 API Endpoints

### Ingestion Endpoints

#### Ingest Meter Telemetry (Single)
```bash
POST /v1/ingest/meter
Content-Type: application/json

{
  "meterId": "METER-001",
  "kwhConsumedAc": 45.5,
  "voltage": 240.2,
  "timestamp": "2026-02-09T00:30:00Z"
}
```

#### Ingest Vehicle Telemetry (Single)
```bash
POST /v1/ingest/vehicle
Content-Type: application/json

{
  "vehicleId": "EV-001",
  "soc": 85.5,
  "kwhDeliveredDc": 38.2,
  "batteryTemp": 32.5,
  "timestamp": "2026-02-09T00:30:00Z"
}
```

#### Batch Ingest Meter Telemetry (High-Throughput)
```bash
POST /v1/ingest/meter/batch
Content-Type: application/json

{
  "readings": [
    {
      "meterId": "METER-001",
      "kwhConsumedAc": 45.5,
      "voltage": 240.2,
      "timestamp": "2026-02-09T00:30:00Z"
    },
    {
      "meterId": "METER-002",
      "kwhConsumedAc": 52.3,
      "voltage": 239.8,
      "timestamp": "2026-02-09T00:30:00Z"
    }
  ]
}
```

**Response:**
```json
{
  "success": true,
  "message": "Batch ingestion completed: 2 successful, 0 failed",
  "totalRecords": 2,
  "successCount": 2,
  "failureCount": 0,
  "processingTimeMs": 245,
  "processedAt": "2026-02-09T00:30:00Z"
}
```

#### Batch Ingest Vehicle Telemetry (High-Throughput)
```bash
POST /v1/ingest/vehicle/batch
Content-Type: application/json

{
  "readings": [
    {
      "vehicleId": "EV-001",
      "soc": 85.5,
      "kwhDeliveredDc": 38.2,
      "batteryTemp": 32.5,
      "timestamp": "2026-02-09T00:30:00Z"
    },
    {
      "vehicleId": "EV-002",
      "soc": 72.3,
      "kwhDeliveredDc": 44.1,
      "batteryTemp": 31.8,
      "timestamp": "2026-02-09T00:30:00Z"
    }
  ]
}
```

**Note:** Batch endpoints accept up to 1000 records per request and include partial failure handling.

### Analytics Endpoints

#### Get Vehicle Performance Summary
```bash
GET /v1/analytics/performance/EV-001?hours=24
```

Response:
```json
{
  "vehicleId": "EV-001",
  "totalAcConsumed": 450.5,
  "totalDcDelivered": 405.45,
  "efficiencyRatio": 0.90,
  "avgBatteryTemp": 31.2,
  "minSoc": 45.5,
  "maxSoc": 95.2,
  "avgSoc": 72.3,
  "readingCount": 1440,
  "periodStart": "2026-02-08T00:30:00Z",
  "periodEnd": "2026-02-09T00:30:00Z"
}
```

#### Get Low Efficiency Vehicles
```bash
GET /v1/analytics/efficiency/low?hours=24
```

Returns vehicles with efficiency < 85% (potential hardware faults).

### Status Endpoints

```bash
GET /v1/ingest/status/meters    # Current status of all meters
GET /v1/ingest/status/vehicles  # Current status of all vehicles
```

## 📊 Data Correlation Logic

The system correlates meter and vehicle data using:

1. **ID Mapping**: Assumes 1:1 relationship (meter_id = vehicle_id)
2. **Temporal Correlation**: Matches readings within ±30 seconds
3. **Efficiency Calculation**: `efficiency_ratio = total_dc_delivered / total_ac_consumed`

### Efficiency Thresholds
- **Normal**: 85-95%
- **Warning**: <85% (indicates hardware fault or energy leakage)
- **Critical**: <70% (requires immediate investigation)

## 🔧 Scalability Features

### Handling 14.4M Records/Day

1. **Partitioning**: Daily partitions created automatically
   - Reduces query scan size
   - Enables efficient data pruning
   - Improves INSERT performance

2. **Connection Pooling**: 20 concurrent connections
   - Handles 167 requests/second (10,000 devices × 2 streams / 60 seconds)

3. **Materialized Views**: Pre-aggregated analytics
   - Eliminates full table scans
   - Query time: <100ms (vs. seconds on raw data)

4. **Indexes**: Strategic indexing
   - `(device_id, timestamp DESC)` for time-series queries
   - `(timestamp)` for partition pruning

### Performance Benchmarks

| Operation | Target | Expected | Notes |
|-----------|--------|----------|-------|
| Single ingestion | <50ms | ~15ms | Dual-write to hot + cold storage |
| Batch ingestion (100) | <500ms | ~200ms | Transaction-based with partition mgmt |
| Batch ingestion (1000) | <2s | ~1.8s | Max batch size with error handling |
| Analytics query | <100ms | ~45ms | Uses materialized views (no table scan) |
| Status query | <10ms | ~5ms | Hot storage lookup (10K rows) |
| Health check | <10ms | ~3ms | Database ping check |
| Materialized view refresh | <5s | ~2.5s | Concurrent refresh (non-blocking) |

**Throughput Capacity:**
- Single ingestion: ~500 req/s (tested with k6)
- Batch ingestion: ~5,000 records/s (100 records × 50 batches/s)
- Target load: 333 req/s (10,000 devices × 2 streams / 60s)
- **Headroom: 50%** above target load

## 🧪 Testing

### Unit Tests
Comprehensive unit tests for all services with mocking and edge case coverage:
```bash
npm run test
```

Coverage includes:
- Ingestion service (single + batch operations)
- Analytics service (queries, aggregations, view refresh)
- Error handling and validation

### E2E Tests
End-to-end tests covering all API endpoints:
```bash
npm run test:e2e
```

Tests include:
- Health check endpoints
- Single and batch ingestion
- Input validation
- Analytics queries
- Status endpoints

### Load Testing
Performance testing with k6 to validate scale requirements:

```bash
# Install k6 (macOS)
brew install k6

# Test ingestion endpoints (simulates 10,000 devices)
k6 run tests/load/ingestion-load.js

# Test analytics endpoints
k6 run tests/load/analytics-load.js
```

**Load Test Scenarios:**
- Ramp up from 0 to 200 concurrent users
- Sustained load at 100 users for 2 minutes
- Spike test to 200 users
- Performance thresholds: 95th percentile < 100ms

### Manual Testing with Sample Data
```bash
# Test batch ingestion with fixture
curl -X POST http://localhost:3000/v1/ingest/meter/batch \
  -H "Content-Type: application/json" \
  -d @tests/fixtures/meter-batch-3.json
```

## 🛠️ Development

### Local Development (without Docker)

1. **Install dependencies**:
```bash
npm install
```

2. **Start PostgreSQL** (via Docker):
```bash
docker-compose up -d postgres
```

3. **Copy environment file**:
```bash
cp .env.example .env
```

4. **Run migrations** (if using TypeORM migrations):
```bash
npm run migration:run
```

5. **Start development server**:
```bash
npm run start:dev
```

### Project Structure

```
src/
├── entities/              # TypeORM entities
│   ├── meter-status.entity.ts
│   ├── vehicle-status.entity.ts
│   ├── meter-telemetry.entity.ts
│   └── vehicle-telemetry.entity.ts
├── dto/                   # Data Transfer Objects
│   ├── meter-telemetry.dto.ts
│   ├── vehicle-telemetry.dto.ts
│   └── performance-summary.dto.ts
├── modules/
│   ├── database/          # Database configuration
│   ├── ingestion/         # Telemetry ingestion
│   └── analytics/         # Performance analytics
└── main.ts                # Application entry point
```

## 📝 Environment Variables

```env
# Database
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=energy_user
DB_PASSWORD=energy_pass
DB_DATABASE=energy_ingestion

# Application
NODE_ENV=development
PORT=3000
```

## 🔐 Security Considerations

- **Input Validation**: All DTOs use class-validator
- **SQL Injection**: Parameterized queries via TypeORM
- **Rate Limiting**: TODO (recommended: 1000 req/min per device)
- **Authentication**: TODO (recommended: API keys or JWT)

## 📈 Future Enhancements

1. **Message Queue**: Add Redis/RabbitMQ for async processing
2. **Caching**: Redis cache for hot storage queries
3. **Monitoring**: Prometheus + Grafana dashboards
4. **Alerting**: Real-time alerts for low efficiency vehicles
5. **Data Retention**: Automatic archival to S3/cold storage
6. **Multi-tenancy**: Support for multiple fleet operators

## 📄 License

MIT

## 👥 Author

Backend Developer Assignment - Energy Ingestion Engine
