import { ApiProperty } from '@nestjs/swagger';
import { IsArray, ValidateNested, ArrayMaxSize, ArrayMinSize } from 'class-validator';
import { Type } from 'class-transformer';
import { MeterTelemetryDto, VehicleTelemetryDto } from './';

export class BatchMeterTelemetryDto {
    @ApiProperty({
        description: 'Array of meter telemetry readings (max 1000)',
        type: [MeterTelemetryDto],
        example: [
            {
                meterId: 'METER-001',
                kwhConsumedAc: 45.5,
                voltage: 240.2,
                timestamp: '2026-02-09T00:30:00Z',
            },
            {
                meterId: 'METER-002',
                kwhConsumedAc: 52.3,
                voltage: 239.8,
                timestamp: '2026-02-09T00:30:00Z',
            },
        ],
    })
    @IsArray()
    @ArrayMinSize(1)
    @ArrayMaxSize(1000)
    @ValidateNested({ each: true })
    @Type(() => MeterTelemetryDto)
    readings: MeterTelemetryDto[];
}

export class BatchVehicleTelemetryDto {
    @ApiProperty({
        description: 'Array of vehicle telemetry readings (max 1000)',
        type: [VehicleTelemetryDto],
        example: [
            {
                vehicleId: 'EV-001',
                soc: 85.5,
                kwhDeliveredDc: 38.2,
                batteryTemp: 32.5,
                timestamp: '2026-02-09T00:30:00Z',
            },
            {
                vehicleId: 'EV-002',
                soc: 72.3,
                kwhDeliveredDc: 44.1,
                batteryTemp: 31.8,
                timestamp: '2026-02-09T00:30:00Z',
            },
        ],
    })
    @IsArray()
    @ArrayMinSize(1)
    @ArrayMaxSize(1000)
    @ValidateNested({ each: true })
    @Type(() => VehicleTelemetryDto)
    readings: VehicleTelemetryDto[];
}

export class BatchIngestionResponseDto {
    @ApiProperty({
        description: 'Overall success status',
        example: true,
    })
    success: boolean;

    @ApiProperty({
        description: 'Summary message',
        example: 'Batch ingestion completed',
    })
    message: string;

    @ApiProperty({
        description: 'Total number of records in batch',
        example: 100,
    })
    totalRecords: number;

    @ApiProperty({
        description: 'Number of successfully ingested records',
        example: 98,
    })
    successCount: number;

    @ApiProperty({
        description: 'Number of failed records',
        example: 2,
    })
    failureCount: number;

    @ApiProperty({
        description: 'Processing time in milliseconds',
        example: 245,
    })
    processingTimeMs: number;

    @ApiProperty({
        description: 'Timestamp when batch was processed',
        example: '2026-02-09T00:30:00Z',
    })
    processedAt: string;

    @ApiProperty({
        description: 'Array of error details for failed records',
        required: false,
        example: [
            {
                index: 5,
                deviceId: 'METER-005',
                error: 'Invalid timestamp format',
            },
        ],
    })
    errors?: Array<{
        index: number;
        deviceId: string;
        error: string;
    }>;
}
