import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsNumber, Min, IsISO8601, IsNotEmpty } from 'class-validator';

export class MeterTelemetryDto {
    @ApiProperty({
        description: 'Unique identifier for the smart meter',
        example: 'METER-001',
        required: true,
    })
    @IsString()
    @IsNotEmpty()
    meterId: string;

    @ApiProperty({
        description: 'AC power consumed from grid (kWh)',
        example: 45.5,
        minimum: 0,
        required: true,
    })
    @IsNumber()
    @Min(0)
    kwhConsumedAc: number;

    @ApiProperty({
        description: 'Voltage reading (V)',
        example: 240.5,
        minimum: 0,
        required: true,
    })
    @IsNumber()
    @Min(0)
    voltage: number;

    @ApiProperty({
        description: 'Timestamp of the reading (ISO 8601 format)',
        example: '2026-02-09T00:30:00Z',
        required: true,
    })
    @IsISO8601()
    timestamp: string;
}
