import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import {
    MeterStatus,
    VehicleStatus,
    MeterTelemetry,
    VehicleTelemetry,
} from '../../entities';
import {
    MeterTelemetryDto,
    VehicleTelemetryDto,
    IngestionResponseDto,
    BatchMeterTelemetryDto,
    BatchVehicleTelemetryDto,
    BatchIngestionResponseDto,
} from '../../dto';

@Injectable()
export class IngestionService {
    private readonly logger = new Logger(IngestionService.name);

    constructor(
        @InjectRepository(MeterStatus)
        private meterStatusRepo: Repository<MeterStatus>,
        @InjectRepository(VehicleStatus)
        private vehicleStatusRepo: Repository<VehicleStatus>,
        @InjectRepository(MeterTelemetry)
        private meterTelemetryRepo: Repository<MeterTelemetry>,
        @InjectRepository(VehicleTelemetry)
        private vehicleTelemetryRepo: Repository<VehicleTelemetry>,
        private dataSource: DataSource,
    ) { }

    /**
     * Dual-write strategy for meter telemetry:
     * 1. INSERT into cold storage (historical audit trail)
     * 2. UPSERT into hot storage (current status for dashboard)
     */
    async ingestMeterData(dto: MeterTelemetryDto): Promise<IngestionResponseDto> {
        const startTime = Date.now();

        try {
            // Ensure partition exists for the timestamp
            await this.ensurePartitionExists('meter_telemetry', new Date(dto.timestamp));

            // Dual-write: Cold storage (INSERT) + Hot storage (UPSERT)
            await Promise.all([
                // Cold storage: Append-only historical data
                this.meterTelemetryRepo.insert({
                    meterId: dto.meterId,
                    kwhConsumedAc: dto.kwhConsumedAc,
                    voltage: dto.voltage,
                    timestamp: new Date(dto.timestamp),
                }),

                // Hot storage: Latest status (UPSERT)
                this.meterStatusRepo.upsert(
                    {
                        meterId: dto.meterId,
                        kwhConsumedAc: dto.kwhConsumedAc,
                        voltage: dto.voltage,
                        lastUpdated: new Date(dto.timestamp),
                    },
                    {
                        conflictPaths: ['meterId'],
                        skipUpdateIfNoValuesChanged: true,
                    },
                ),
            ]);

            const duration = Date.now() - startTime;
            this.logger.debug(`Meter ${dto.meterId} ingested in ${duration}ms`);

            return {
                success: true,
                message: 'Meter telemetry ingested successfully',
                deviceId: dto.meterId,
                processedAt: new Date().toISOString(),
            };
        } catch (error) {
            this.logger.error(`Failed to ingest meter data: ${error.message}`, error.stack);
            throw error;
        }
    }

    /**
     * Dual-write strategy for vehicle telemetry:
     * 1. INSERT into cold storage (historical audit trail)
     * 2. UPSERT into hot storage (current status for dashboard)
     */
    async ingestVehicleData(dto: VehicleTelemetryDto): Promise<IngestionResponseDto> {
        const startTime = Date.now();

        try {
            // Ensure partition exists for the timestamp
            await this.ensurePartitionExists('vehicle_telemetry', new Date(dto.timestamp));

            // Dual-write: Cold storage (INSERT) + Hot storage (UPSERT)
            await Promise.all([
                // Cold storage: Append-only historical data
                this.vehicleTelemetryRepo.insert({
                    vehicleId: dto.vehicleId,
                    soc: dto.soc,
                    kwhDeliveredDc: dto.kwhDeliveredDc,
                    batteryTemp: dto.batteryTemp,
                    timestamp: new Date(dto.timestamp),
                }),

                // Hot storage: Latest status (UPSERT)
                this.vehicleStatusRepo.upsert(
                    {
                        vehicleId: dto.vehicleId,
                        soc: dto.soc,
                        kwhDeliveredDc: dto.kwhDeliveredDc,
                        batteryTemp: dto.batteryTemp,
                        lastUpdated: new Date(dto.timestamp),
                    },
                    {
                        conflictPaths: ['vehicleId'],
                        skipUpdateIfNoValuesChanged: true,
                    },
                ),
            ]);

            const duration = Date.now() - startTime;
            this.logger.debug(`Vehicle ${dto.vehicleId} ingested in ${duration}ms`);

            return {
                success: true,
                message: 'Vehicle telemetry ingested successfully',
                deviceId: dto.vehicleId,
                processedAt: new Date().toISOString(),
            };
        } catch (error) {
            this.logger.error(`Failed to ingest vehicle data: ${error.message}`, error.stack);
            throw error;
        }
    }

    /**
     * Ensure partition exists for the given date
     * Calls PostgreSQL function to create partition if not exists
     */
    private async ensurePartitionExists(tableName: string, date: Date): Promise<void> {
        try {
            await this.dataSource.query(
                'SELECT create_partition_if_not_exists($1, $2::date)',
                [tableName, date.toISOString().split('T')[0]],
            );
        } catch (error) {
            this.logger.warn(`Partition creation warning for ${tableName}: ${error.message}`);
            // Don't throw - partition might already exist
        }
    }

    /**
     * Get current status for all meters
     */
    async getAllMeterStatus(): Promise<MeterStatus[]> {
        return this.meterStatusRepo.find({
            order: { lastUpdated: 'DESC' },
            take: 100,
        });
    }

    /**
     * Get current status for all vehicles
     */
    async getAllVehicleStatus(): Promise<VehicleStatus[]> {
        return this.vehicleStatusRepo.find({
            order: { lastUpdated: 'DESC' },
            take: 100,
        });
    }

    /**
     * Batch ingestion for meter telemetry
     * Optimized for high-throughput scenarios (up to 1000 records per batch)
     * Uses bulk INSERT for cold storage and individual UPSERT for hot storage
     */
    async ingestMeterDataBatch(dto: BatchMeterTelemetryDto): Promise<BatchIngestionResponseDto> {
        const startTime = Date.now();
        const totalRecords = dto.readings.length;
        let successCount = 0;
        let failureCount = 0;
        const errors: Array<{ index: number; deviceId: string; error: string }> = [];

        this.logger.log(`Starting batch ingestion of ${totalRecords} meter readings`);

        // Use transaction for atomicity
        const queryRunner = this.dataSource.createQueryRunner();
        await queryRunner.connect();
        await queryRunner.startTransaction();

        try {
            // Group readings by date for partition management
            const partitionDates = new Set<string>();
            dto.readings.forEach((reading) => {
                const date = new Date(reading.timestamp).toISOString().split('T')[0];
                partitionDates.add(date);
            });

            // Ensure all required partitions exist
            for (const date of partitionDates) {
                await this.ensurePartitionExists('meter_telemetry', new Date(date));
            }

            // Process each reading
            for (let i = 0; i < dto.readings.length; i++) {
                const reading = dto.readings[i];
                try {
                    // Cold storage: INSERT
                    await queryRunner.manager.insert(MeterTelemetry, {
                        meterId: reading.meterId,
                        kwhConsumedAc: reading.kwhConsumedAc,
                        voltage: reading.voltage,
                        timestamp: new Date(reading.timestamp),
                    });

                    // Hot storage: UPSERT
                    await queryRunner.manager.upsert(
                        MeterStatus,
                        {
                            meterId: reading.meterId,
                            kwhConsumedAc: reading.kwhConsumedAc,
                            voltage: reading.voltage,
                            lastUpdated: new Date(reading.timestamp),
                        },
                        {
                            conflictPaths: ['meterId'],
                            skipUpdateIfNoValuesChanged: true,
                        },
                    );

                    successCount++;
                } catch (error) {
                    failureCount++;
                    errors.push({
                        index: i,
                        deviceId: reading.meterId,
                        error: error.message,
                    });
                    this.logger.warn(
                        `Failed to ingest meter reading at index ${i}: ${error.message}`,
                    );
                }
            }

            await queryRunner.commitTransaction();

            const duration = Date.now() - startTime;
            this.logger.log(
                `Batch ingestion completed: ${successCount}/${totalRecords} successful in ${duration}ms`,
            );

            return {
                success: failureCount === 0,
                message: `Batch ingestion completed: ${successCount} successful, ${failureCount} failed`,
                totalRecords,
                successCount,
                failureCount,
                processingTimeMs: duration,
                processedAt: new Date().toISOString(),
                errors: errors.length > 0 ? errors : undefined,
            };
        } catch (error) {
            await queryRunner.rollbackTransaction();
            this.logger.error(`Batch ingestion failed: ${error.message}`, error.stack);
            throw error;
        } finally {
            await queryRunner.release();
        }
    }

    /**
     * Batch ingestion for vehicle telemetry
     * Optimized for high-throughput scenarios (up to 1000 records per batch)
     * Uses bulk INSERT for cold storage and individual UPSERT for hot storage
     */
    async ingestVehicleDataBatch(
        dto: BatchVehicleTelemetryDto,
    ): Promise<BatchIngestionResponseDto> {
        const startTime = Date.now();
        const totalRecords = dto.readings.length;
        let successCount = 0;
        let failureCount = 0;
        const errors: Array<{ index: number; deviceId: string; error: string }> = [];

        this.logger.log(`Starting batch ingestion of ${totalRecords} vehicle readings`);

        // Use transaction for atomicity
        const queryRunner = this.dataSource.createQueryRunner();
        await queryRunner.connect();
        await queryRunner.startTransaction();

        try {
            // Group readings by date for partition management
            const partitionDates = new Set<string>();
            dto.readings.forEach((reading) => {
                const date = new Date(reading.timestamp).toISOString().split('T')[0];
                partitionDates.add(date);
            });

            // Ensure all required partitions exist
            for (const date of partitionDates) {
                await this.ensurePartitionExists('vehicle_telemetry', new Date(date));
            }

            // Process each reading
            for (let i = 0; i < dto.readings.length; i++) {
                const reading = dto.readings[i];
                try {
                    // Cold storage: INSERT
                    await queryRunner.manager.insert(VehicleTelemetry, {
                        vehicleId: reading.vehicleId,
                        soc: reading.soc,
                        kwhDeliveredDc: reading.kwhDeliveredDc,
                        batteryTemp: reading.batteryTemp,
                        timestamp: new Date(reading.timestamp),
                    });

                    // Hot storage: UPSERT
                    await queryRunner.manager.upsert(
                        VehicleStatus,
                        {
                            vehicleId: reading.vehicleId,
                            soc: reading.soc,
                            kwhDeliveredDc: reading.kwhDeliveredDc,
                            batteryTemp: reading.batteryTemp,
                            lastUpdated: new Date(reading.timestamp),
                        },
                        {
                            conflictPaths: ['vehicleId'],
                            skipUpdateIfNoValuesChanged: true,
                        },
                    );

                    successCount++;
                } catch (error) {
                    failureCount++;
                    errors.push({
                        index: i,
                        deviceId: reading.vehicleId,
                        error: error.message,
                    });
                    this.logger.warn(
                        `Failed to ingest vehicle reading at index ${i}: ${error.message}`,
                    );
                }
            }

            await queryRunner.commitTransaction();

            const duration = Date.now() - startTime;
            this.logger.log(
                `Batch ingestion completed: ${successCount}/${totalRecords} successful in ${duration}ms`,
            );

            return {
                success: failureCount === 0,
                message: `Batch ingestion completed: ${successCount} successful, ${failureCount} failed`,
                totalRecords,
                successCount,
                failureCount,
                processingTimeMs: duration,
                processedAt: new Date().toISOString(),
                errors: errors.length > 0 ? errors : undefined,
            };
        } catch (error) {
            await queryRunner.rollbackTransaction();
            this.logger.error(`Batch ingestion failed: ${error.message}`, error.stack);
            throw error;
        } finally {
            await queryRunner.release();
        }
    }
}
