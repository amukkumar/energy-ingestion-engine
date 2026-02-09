import { ApiProperty } from '@nestjs/swagger';

export class IngestionResponseDto {
    @ApiProperty({
        description: 'Success status of the ingestion',
        example: true,
    })
    success: boolean;

    @ApiProperty({
        description: 'Response message',
        example: 'Telemetry data ingested successfully',
    })
    message: string;

    @ApiProperty({
        description: 'Device ID that was ingested',
        example: 'METER-001',
    })
    deviceId: string;

    @ApiProperty({
        description: 'Timestamp when the data was processed',
        example: '2026-02-09T00:30:00Z',
    })
    processedAt: string;
}
