import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsNumber, Min, Max, IsISO8601, IsNotEmpty } from 'class-validator';

export class VehicleTelemetryDto {
    @ApiProperty({
        description: 'Unique identifier for the EV vehicle',
        example: 'EV-001',
        required: true,
    })
    @IsString()
    @IsNotEmpty()
    vehicleId: string;

    @ApiProperty({
        description: 'State of Charge - Battery percentage',
        example: 85.5,
        minimum: 0,
        maximum: 100,
        required: true,
    })
    @IsNumber()
    @Min(0)
    @Max(100)
    soc: number;

    @ApiProperty({
        description: 'DC power delivered to battery (kWh)',
        example: 38.2,
        minimum: 0,
        required: true,
    })
    @IsNumber()
    @Min(0)
    kwhDeliveredDc: number;

    @ApiProperty({
        description: 'Battery temperature (°C)',
        example: 32.5,
        required: true,
    })
    @IsNumber()
    batteryTemp: number;

    @ApiProperty({
        description: 'Timestamp of the reading (ISO 8601 format)',
        example: '2026-02-09T00:30:00Z',
        required: true,
    })
    @IsISO8601()
    timestamp: string;
}
