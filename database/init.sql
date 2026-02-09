-- Energy Ingestion Engine Database Schema
-- Hot/Cold Storage Strategy for High-Scale Telemetry

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================
-- HOT STORAGE: Current Device Status
-- ============================================

-- Latest meter status (UPSERT target for real-time dashboard)
CREATE TABLE IF NOT EXISTS meter_status (
    meter_id VARCHAR(50) PRIMARY KEY,
    kwh_consumed_ac DECIMAL(10,2) NOT NULL,
    voltage DECIMAL(6,2) NOT NULL,
    last_updated TIMESTAMP NOT NULL DEFAULT NOW(),
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_meter_status_updated ON meter_status(last_updated DESC);

-- Latest vehicle status (UPSERT target for real-time dashboard)
CREATE TABLE IF NOT EXISTS vehicle_status (
    vehicle_id VARCHAR(50) PRIMARY KEY,
    soc DECIMAL(5,2) NOT NULL CHECK (soc >= 0 AND soc <= 100),
    kwh_delivered_dc DECIMAL(10,2) NOT NULL,
    battery_temp DECIMAL(5,2) NOT NULL,
    last_updated TIMESTAMP NOT NULL DEFAULT NOW(),
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_vehicle_status_updated ON vehicle_status(last_updated DESC);

-- ============================================
-- COLD STORAGE: Historical Telemetry
-- ============================================

-- Historical meter readings (INSERT only, partitioned by day)
CREATE TABLE IF NOT EXISTS meter_telemetry (
    id BIGSERIAL,
    meter_id VARCHAR(50) NOT NULL,
    kwh_consumed_ac DECIMAL(10,2) NOT NULL,
    voltage DECIMAL(6,2) NOT NULL,
    timestamp TIMESTAMP NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id, timestamp)
) PARTITION BY RANGE (timestamp);

-- Create indexes on partitioned table
CREATE INDEX idx_meter_telemetry_meter_time ON meter_telemetry(meter_id, timestamp DESC);
CREATE INDEX idx_meter_telemetry_timestamp ON meter_telemetry(timestamp DESC);

-- Historical vehicle readings (INSERT only, partitioned by day)
CREATE TABLE IF NOT EXISTS vehicle_telemetry (
    id BIGSERIAL,
    vehicle_id VARCHAR(50) NOT NULL,
    soc DECIMAL(5,2) NOT NULL CHECK (soc >= 0 AND soc <= 100),
    kwh_delivered_dc DECIMAL(10,2) NOT NULL,
    battery_temp DECIMAL(5,2) NOT NULL,
    timestamp TIMESTAMP NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id, timestamp)
) PARTITION BY RANGE (timestamp);

-- Create indexes on partitioned table
CREATE INDEX idx_vehicle_telemetry_vehicle_time ON vehicle_telemetry(vehicle_id, timestamp DESC);
CREATE INDEX idx_vehicle_telemetry_timestamp ON vehicle_telemetry(timestamp DESC);

-- ============================================
-- PARTITION MANAGEMENT
-- ============================================

-- Function to create daily partitions automatically
CREATE OR REPLACE FUNCTION create_partition_if_not_exists(
    parent_table TEXT,
    partition_date DATE
) RETURNS VOID AS $$
DECLARE
    partition_name TEXT;
    start_date TEXT;
    end_date TEXT;
BEGIN
    partition_name := parent_table || '_' || TO_CHAR(partition_date, 'YYYY_MM_DD');
    start_date := partition_date::TEXT;
    end_date := (partition_date + INTERVAL '1 day')::TEXT;
    
    IF NOT EXISTS (
        SELECT 1 FROM pg_class WHERE relname = partition_name
    ) THEN
        EXECUTE format(
            'CREATE TABLE IF NOT EXISTS %I PARTITION OF %I FOR VALUES FROM (%L) TO (%L)',
            partition_name, parent_table, start_date, end_date
        );
        RAISE NOTICE 'Created partition: %', partition_name;
    END IF;
END;
$$ LANGUAGE plpgsql;

-- Create partitions for the next 7 days (initial setup)
DO $$
DECLARE
    i INTEGER;
BEGIN
    FOR i IN 0..6 LOOP
        PERFORM create_partition_if_not_exists('meter_telemetry', CURRENT_DATE + i);
        PERFORM create_partition_if_not_exists('vehicle_telemetry', CURRENT_DATE + i);
    END LOOP;
END $$;

-- ============================================
-- MATERIALIZED VIEW: Analytics Pre-aggregation
-- ============================================

-- Pre-aggregated daily summaries for fast analytics queries
CREATE MATERIALIZED VIEW IF NOT EXISTS vehicle_daily_summary AS
SELECT 
    v.vehicle_id,
    DATE_TRUNC('day', v.timestamp) as day,
    COUNT(*) as reading_count,
    SUM(v.kwh_delivered_dc) as total_dc_delivered,
    AVG(v.battery_temp) as avg_battery_temp,
    MIN(v.soc) as min_soc,
    MAX(v.soc) as max_soc,
    AVG(v.soc) as avg_soc,
    -- Correlation with meter data (assuming 1:1 mapping via ID)
    SUM(m.kwh_consumed_ac) as total_ac_consumed,
    CASE 
        WHEN SUM(m.kwh_consumed_ac) > 0 THEN 
            SUM(v.kwh_delivered_dc) / SUM(m.kwh_consumed_ac)
        ELSE NULL 
    END as efficiency_ratio
FROM vehicle_telemetry v
LEFT JOIN meter_telemetry m 
    ON v.vehicle_id = m.meter_id  
    AND v.timestamp BETWEEN m.timestamp - INTERVAL '30 seconds' 
                        AND m.timestamp + INTERVAL '30 seconds'
WHERE v.timestamp >= NOW() - INTERVAL '30 days'
GROUP BY v.vehicle_id, DATE_TRUNC('day', v.timestamp);

-- Create unique index for fast lookups and concurrent refresh
CREATE UNIQUE INDEX idx_vehicle_daily_summary_unique 
    ON vehicle_daily_summary(vehicle_id, day);

-- Create index for time-based queries
CREATE INDEX idx_vehicle_daily_summary_day 
    ON vehicle_daily_summary(day DESC);

-- ============================================
-- HELPER FUNCTIONS
-- ============================================

-- Function to refresh materialized view (can be called by cron job)
CREATE OR REPLACE FUNCTION refresh_analytics_view() 
RETURNS VOID AS $$
BEGIN
    REFRESH MATERIALIZED VIEW CONCURRENTLY vehicle_daily_summary;
    RAISE NOTICE 'Refreshed vehicle_daily_summary at %', NOW();
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- SAMPLE DATA (for testing)
-- ============================================

-- Insert sample meter data
INSERT INTO meter_status (meter_id, kwh_consumed_ac, voltage, last_updated) VALUES
    ('METER-001', 45.5, 240.2, NOW() - INTERVAL '1 minute'),
    ('METER-002', 52.3, 239.8, NOW() - INTERVAL '2 minutes'),
    ('METER-003', 38.7, 241.1, NOW() - INTERVAL '30 seconds')
ON CONFLICT (meter_id) DO NOTHING;

-- Insert sample vehicle data
INSERT INTO vehicle_status (vehicle_id, soc, kwh_delivered_dc, battery_temp, last_updated) VALUES
    ('EV-001', 85.5, 38.2, 32.5, NOW() - INTERVAL '1 minute'),
    ('EV-002', 72.3, 44.1, 31.8, NOW() - INTERVAL '2 minutes'),
    ('EV-003', 91.2, 33.5, 30.2, NOW() - INTERVAL '30 seconds')
ON CONFLICT (vehicle_id) DO NOTHING;

-- Insert historical telemetry for testing
INSERT INTO meter_telemetry (meter_id, kwh_consumed_ac, voltage, timestamp)
SELECT 
    'METER-' || LPAD((i % 10 + 1)::TEXT, 3, '0'),
    (RANDOM() * 50 + 20)::DECIMAL(10,2),
    (RANDOM() * 10 + 235)::DECIMAL(6,2),
    NOW() - (i || ' minutes')::INTERVAL
FROM generate_series(1, 100) AS i;

INSERT INTO vehicle_telemetry (vehicle_id, soc, kwh_delivered_dc, battery_temp, timestamp)
SELECT 
    'EV-' || LPAD((i % 10 + 1)::TEXT, 3, '0'),
    (RANDOM() * 40 + 60)::DECIMAL(5,2),
    (RANDOM() * 30 + 20)::DECIMAL(10,2),
    (RANDOM() * 10 + 25)::DECIMAL(5,2),
    NOW() - (i || ' minutes')::INTERVAL
FROM generate_series(1, 100) AS i;

-- Refresh the materialized view with initial data
REFRESH MATERIALIZED VIEW vehicle_daily_summary;

-- ============================================
-- VERIFICATION QUERIES
-- ============================================

-- Check partition creation
-- SELECT tablename FROM pg_tables WHERE tablename LIKE 'meter_telemetry_%' OR tablename LIKE 'vehicle_telemetry_%' ORDER BY tablename;

-- Check data distribution
-- SELECT COUNT(*) as total_meters FROM meter_telemetry;
-- SELECT COUNT(*) as total_vehicles FROM vehicle_telemetry;

-- Test analytics view
-- SELECT * FROM vehicle_daily_summary ORDER BY day DESC, vehicle_id LIMIT 10;
