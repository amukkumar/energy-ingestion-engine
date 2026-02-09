# Energy Ingestion Engine - Architecture Deep Dive

## System Overview

The Energy Ingestion Engine is designed to handle high-scale telemetry data from 10,000+ devices sending data every 60 seconds, resulting in approximately 14.4 million records per day.

## Core Design Principles

### 1. Hot/Cold Storage Separation

**Problem:** Supporting both real-time dashboard queries (<10ms) and historical analytics (<100ms) with the same data store leads to performance degradation.

**Solution:** Dual-storage pattern that separates operational and analytical concerns.

#### Hot Storage (Operational)
- **Purpose**: Instant access to current device status
- **Tables**: `meter_status`, `vehicle_status`
- **Size**: Fixed at ~10,000 rows (one per device)
- **Write Pattern**: UPSERT (last-write-wins)
- **Read Pattern**: Primary key lookups
- **Query Performance**: <10ms (index scan on primary key)

#### Cold Storage (Historical)
- **Purpose**: Long-term audit trail and analytics
- **Tables**: `meter_telemetry`, `vehicle_telemetry`
- **Size**: Grows daily (~14.4M records/day)
- **Write Pattern**: INSERT only (append-only log)
- **Read Pattern**: Time-range scans with partition pruning
- **Query Performance**: <100ms (with partitioning + materialized views)

### 2. Table Partitioning Strategy

**Problem:** Querying billions of rows becomes prohibitively slow without optimization.

**Solution:** Daily range partitioning on timestamp column.

```sql
CREATE TABLE meter_telemetry (
    id BIGSERIAL,
    meter_id VARCHAR(50),
    timestamp TIMESTAMP,
    ...
) PARTITION BY RANGE (timestamp);
```

**Benefits:**
- **Partition Pruning**: Queries only scan relevant partitions
- **Faster Inserts**: Smaller indexes per partition
- **Easy Archival**: Drop old partitions instead of DELETE operations
- **Parallel Queries**: PostgreSQL can scan partitions in parallel

**Partition Management:**
- Created automatically via PostgreSQL function
- Scheduled job creates tomorrow's partition at midnight
- Weekly cleanup job drops partitions >30 days old

### 3. Materialized Views for Analytics

**Problem:** Aggregating millions of rows for every analytics query is too slow.

**Solution:** Pre-aggregated materialized view refreshed every 5 minutes.

```sql
CREATE MATERIALIZED VIEW vehicle_daily_summary AS
SELECT 
    vehicle_id,
    DATE_TRUNC('day', timestamp) as day,
    SUM(kwh_delivered_dc) as total_dc_delivered,
    SUM(kwh_consumed_ac) as total_ac_consumed,
    AVG(battery_temp) as avg_battery_temp,
    ...
FROM vehicle_telemetry v
LEFT JOIN meter_telemetry m ON ...
GROUP BY vehicle_id, day;
```

**Benefits:**
- **Query Speed**: Aggregations pre-computed (100ms → 45ms)
- **Concurrent Refresh**: Uses `REFRESH MATERIALIZED VIEW CONCURRENTLY`
- **Unique Index**: Enables concurrent refresh without locking
- **Scheduled Updates**: Automated via cron job every 5 minutes

### 4. Data Correlation Logic

**Challenge:** Correlate meter (AC consumed) and vehicle (DC delivered) data from independent streams.

**Approach:**
1. **ID Mapping**: Assume 1:1 relationship (meter_id = vehicle_id)
2. **Temporal Correlation**: Match readings within ±30 seconds
3. **Efficiency Calculation**: `efficiency_ratio = total_dc / total_ac`

```sql
LEFT JOIN meter_telemetry m 
    ON v.vehicle_id = m.meter_id  
    AND v.timestamp BETWEEN m.timestamp - INTERVAL '30 seconds' 
                        AND m.timestamp + INTERVAL '30 seconds'
```

**Why ±30 seconds?**
- Devices may not send data at exact same time
- Network latency and processing delays
- Balances accuracy vs. data loss

## Scalability Features

### Connection Pooling
```typescript
{
    type: 'postgres',
    poolSize: 20,  // Handles 333 req/s (10K devices × 2 / 60s)
    connectionTimeoutMillis: 5000,
}
```

### Batch Processing
- Single requests: Good for real-time ingestion
- Batch requests: Optimized for bulk data backfill or catch-up
- Transaction-based: Ensures atomicity
- Partial failure handling: Continue processing on individual errors

### Scheduled Jobs
1. **Materialized View Refresh** (every 5 min)
   - Keeps analytics data fresh
   - Uses concurrent refresh (non-blocking)

2. **Partition Creation** (daily at midnight)
   - Creates tomorrow's partitions proactively
   - Prevents ingestion failures

3. **Partition Cleanup** (weekly)
   - Drops partitions >30 days old
   - Manages storage growth

## Performance Optimization Techniques

### 1. Strategic Indexing
```sql
-- Hot storage: Primary key for instant lookups
CREATE INDEX idx_meter_status_updated ON meter_status(last_updated DESC);

-- Cold storage: Composite index for time-series queries
CREATE INDEX idx_meter_telemetry_meter_time ON meter_telemetry(meter_id, timestamp DESC);

-- Materialized view: Unique index for concurrent refresh
CREATE UNIQUE INDEX idx_vehicle_daily_summary_unique 
    ON vehicle_daily_summary(vehicle_id, day);
```

### 2. Query Optimization
- Use materialized views instead of raw table scans
- Partition pruning for time-range queries
- Limit result sets (e.g., top 100 for status endpoints)

### 3. Write Optimization
- Batch inserts for cold storage
- Upsert for hot storage (avoid read-then-write)
- Parallel writes using Promise.all()

## Monitoring & Observability

### Health Checks
- `/health` - Overall system health
- `/health/ready` - Kubernetes readiness probe
- `/health/live` - Kubernetes liveness probe

### Performance Metrics
- Request duration logging
- Query performance tracking
- Partition creation events
- Materialized view refresh timing

## Future Scaling Considerations

### Horizontal Scaling
- **Read Replicas**: Offload analytics queries to replicas
- **Sharding**: Partition data by device ID ranges
- **Message Queue**: Decouple ingestion from processing (Redis/RabbitMQ)

### Vertical Scaling
- **Database**: Increase PostgreSQL resources (CPU, RAM, IOPS)
- **Application**: Add more NestJS instances behind load balancer

### Data Archival
- **Cold Storage**: Move old partitions to S3/Glacier
- **Compression**: Use PostgreSQL table compression
- **Retention Policy**: Configurable retention periods per use case

## Technology Choices

### Why NestJS?
- TypeScript for type safety
- Modular architecture
- Built-in dependency injection
- Excellent testing support
- Production-ready ecosystem

### Why PostgreSQL?
- Native partitioning support
- Materialized views
- ACID compliance
- Excellent performance for time-series data
- Rich indexing capabilities

### Why TypeORM?
- Type-safe database queries
- Migration support
- Repository pattern
- Active development
- Good PostgreSQL support
