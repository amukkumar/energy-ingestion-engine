import { Entity, Column, PrimaryColumn, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

@Entity('vehicle_status')
@Index('idx_vehicle_status_updated', ['lastUpdated'])
export class VehicleStatus {
    @PrimaryColumn({ name: 'vehicle_id', type: 'varchar', length: 50 })
    vehicleId: string;

    @Column({ type: 'decimal', precision: 5, scale: 2 })
    soc: number;

    @Column({ name: 'kwh_delivered_dc', type: 'decimal', precision: 10, scale: 2 })
    kwhDeliveredDc: number;

    @Column({ name: 'battery_temp', type: 'decimal', precision: 5, scale: 2 })
    batteryTemp: number;

    @UpdateDateColumn({ name: 'last_updated', type: 'timestamp' })
    lastUpdated: Date;

    @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
    createdAt: Date;
}
