import { Entity, Column, PrimaryColumn, CreateDateColumn, Index } from 'typeorm';

@Entity('meter_telemetry')
@Index('idx_meter_telemetry_meter_time', ['meterId', 'timestamp'])
@Index('idx_meter_telemetry_timestamp', ['timestamp'])
export class MeterTelemetry {
    @PrimaryColumn({ type: 'bigint', generated: 'increment' })
    id: number;

    @Column({ name: 'meter_id', type: 'varchar', length: 50 })
    meterId: string;

    @Column({ name: 'kwh_consumed_ac', type: 'decimal', precision: 10, scale: 2 })
    kwhConsumedAc: number;

    @Column({ type: 'decimal', precision: 6, scale: 2 })
    voltage: number;

    @PrimaryColumn({ type: 'timestamp' })
    timestamp: Date;

    @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
    createdAt: Date;
}
