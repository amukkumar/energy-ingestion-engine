import { ApiProperty } from '@nestjs/swagger';

export class PerformanceSummaryDto {
    @ApiProperty({
        description: 'Vehicle identifier',
        example: 'EV-001',
    })
    vehicleId: string;

    @ApiProperty({
        description: 'Total AC energy consumed from grid (kWh)',
        example: 450.5,
    })
    totalAcConsumed: number;

    @ApiProperty({
        description: 'Total DC energy delivered to battery (kWh)',
        example: 405.45,
    })
    totalDcDelivered: number;

    @ApiProperty({
        description: 'Efficiency ratio (DC/AC) - typically 0.85-0.95',
        example: 0.90,
        minimum: 0,
        maximum: 1,
    })
    efficiencyRatio: number;

    @ApiProperty({
        description: 'Average battery temperature over the period (°C)',
        example: 31.2,
    })
    avgBatteryTemp: number;

    @ApiProperty({
        description: 'Minimum State of Charge during the period (%)',
        example: 45.5,
    })
    minSoc: number;

    @ApiProperty({
        description: 'Maximum State of Charge during the period (%)',
        example: 95.2,
    })
    maxSoc: number;

    @ApiProperty({
        description: 'Average State of Charge during the period (%)',
        example: 72.3,
    })
    avgSoc: number;

    @ApiProperty({
        description: 'Number of telemetry readings in the period',
        example: 1440,
    })
    readingCount: number;

    @ApiProperty({
        description: 'Start of the analysis period',
        example: '2026-02-08T00:30:00Z',
    })
    periodStart: string;

    @ApiProperty({
        description: 'End of the analysis period',
        example: '2026-02-09T00:30:00Z',
    })
    periodEnd: string;
}
