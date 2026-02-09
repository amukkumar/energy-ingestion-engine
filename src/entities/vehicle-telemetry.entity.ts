import { Entity, Column, PrimaryColumn, CreateDateColumn, Index } from 'typeorm';

@Entity('vehicle_telemetry')
@Index('idx_vehicle_telemetry_vehicle_time', ['vehicleId', 'timestamp'])
@Index('idx_vehicle_telemetry_timestamp', ['timestamp'])
export class VehicleTelemetry {
    @PrimaryColumn({ type: 'bigint', generated: 'increment' })
    id: number;

    @Column({ name: 'vehicle_id', type: 'varchar', length: 50 })
    vehicleId: string;

    @Column({ type: 'decimal', precision: 5, scale: 2 })
    soc: number;

    @Column({ name: 'kwh_delivered_dc', type: 'decimal', precision: 10, scale: 2 })
    kwhDeliveredDc: number;

    @Column({ name: 'battery_temp', type: 'decimal', precision: 5, scale: 2 })
    batteryTemp: number;

    @PrimaryColumn({ type: 'timestamp' })
    timestamp: Date;

    @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
    createdAt: Date;
}
