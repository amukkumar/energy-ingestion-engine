import { Controller, Post, Get, Body, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBody } from '@nestjs/swagger';
import { IngestionService } from './ingestion.service';
import {
    MeterTelemetryDto,
    VehicleTelemetryDto,
    IngestionResponseDto,
    BatchMeterTelemetryDto,
    BatchVehicleTelemetryDto,
    BatchIngestionResponseDto,
} from '../../dto';
import { MeterStatus, VehicleStatus } from '../../entities';

@ApiTags('ingestion')
@Controller('v1/ingest')
export class IngestionController {
    constructor(private readonly ingestionService: IngestionService) { }

    @Post('meter')
    @HttpCode(HttpStatus.CREATED)
    @ApiOperation({
        summary: 'Ingest meter telemetry data',
        description: 'Accepts smart meter readings (AC power consumption and voltage). Data is stored in both hot storage (current status) and cold storage (historical audit trail).',
    })
    @ApiResponse({
        status: 201,
        description: 'Telemetry successfully ingested',
        type: IngestionResponseDto,
    })
    @ApiResponse({
        status: 400,
        description: 'Invalid data format or validation error',
    })
    @ApiResponse({
        status: 500,
        description: 'Internal server error during ingestion',
    })
    @ApiBody({ type: MeterTelemetryDto })
    async ingestMeter(
        @Body() dto: MeterTelemetryDto,
    ): Promise<IngestionResponseDto> {
        return this.ingestionService.ingestMeterData(dto);
    }

    @Post('vehicle')
    @HttpCode(HttpStatus.CREATED)
    @ApiOperation({
        summary: 'Ingest vehicle telemetry data',
        description: 'Accepts EV vehicle readings (SoC, DC power delivered, battery temperature). Data is stored in both hot storage (current status) and cold storage (historical audit trail).',
    })
    @ApiResponse({
        status: 201,
        description: 'Telemetry successfully ingested',
        type: IngestionResponseDto,
    })
    @ApiResponse({
        status: 400,
        description: 'Invalid data format or validation error',
    })
    @ApiResponse({
        status: 500,
        description: 'Internal server error during ingestion',
    })
    @ApiBody({ type: VehicleTelemetryDto })
    async ingestVehicle(
        @Body() dto: VehicleTelemetryDto,
    ): Promise<IngestionResponseDto> {
        return this.ingestionService.ingestVehicleData(dto);
    }

    @Get('status/meters')
    @ApiOperation({
        summary: 'Get current status of all meters',
        description: 'Returns the latest status for up to 100 meters from hot storage.',
    })
    @ApiResponse({
        status: 200,
        description: 'List of meter statuses',
        type: [MeterStatus],
    })
    async getMeterStatus(): Promise<MeterStatus[]> {
        return this.ingestionService.getAllMeterStatus();
    }

    @Get('status/vehicles')
    @ApiOperation({
        summary: 'Get current status of all vehicles',
        description: 'Returns the latest status for up to 100 vehicles from hot storage.',
    })
    @ApiResponse({
        status: 200,
        description: 'List of vehicle statuses',
        type: [VehicleStatus],
    })
    async getVehicleStatus(): Promise<VehicleStatus[]> {
        return this.ingestionService.getAllVehicleStatus();
    }

    @Post('meter/batch')
    @HttpCode(HttpStatus.CREATED)
    @ApiOperation({
        summary: 'Batch ingest meter telemetry data',
        description: 'Accepts up to 1000 meter readings in a single request for high-throughput scenarios. Optimized for bulk ingestion with transaction support and partial failure handling.',
    })
    @ApiResponse({
        status: 201,
        description: 'Batch ingestion completed (may include partial failures)',
        type: BatchIngestionResponseDto,
    })
    @ApiResponse({
        status: 400,
        description: 'Invalid data format or batch size exceeded',
    })
    @ApiResponse({
        status: 500,
        description: 'Internal server error during batch ingestion',
    })
    @ApiBody({ type: BatchMeterTelemetryDto })
    async ingestMeterBatch(
        @Body() dto: BatchMeterTelemetryDto,
    ): Promise<BatchIngestionResponseDto> {
        return this.ingestionService.ingestMeterDataBatch(dto);
    }

    @Post('vehicle/batch')
    @HttpCode(HttpStatus.CREATED)
    @ApiOperation({
        summary: 'Batch ingest vehicle telemetry data',
        description: 'Accepts up to 1000 vehicle readings in a single request for high-throughput scenarios. Optimized for bulk ingestion with transaction support and partial failure handling.',
    })
    @ApiResponse({
        status: 201,
        description: 'Batch ingestion completed (may include partial failures)',
        type: BatchIngestionResponseDto,
    })
    @ApiResponse({
        status: 400,
        description: 'Invalid data format or batch size exceeded',
    })
    @ApiResponse({
        status: 500,
        description: 'Internal server error during batch ingestion',
    })
    @ApiBody({ type: BatchVehicleTelemetryDto })
    async ingestVehicleBatch(
        @Body() dto: BatchVehicleTelemetryDto,
    ): Promise<BatchIngestionResponseDto> {
        return this.ingestionService.ingestVehicleDataBatch(dto);
    }
}
