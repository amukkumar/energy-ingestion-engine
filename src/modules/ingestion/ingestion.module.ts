import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IngestionController } from './ingestion.controller';
import { IngestionService } from './ingestion.service';
import {
    MeterStatus,
    VehicleStatus,
    MeterTelemetry,
    VehicleTelemetry,
} from '../../entities';

@Module({
    imports: [
        TypeOrmModule.forFeature([
            MeterStatus,
            VehicleStatus,
            MeterTelemetry,
            VehicleTelemetry,
        ]),
    ],
    controllers: [IngestionController],
    providers: [IngestionService],
    exports: [IngestionService],
})
export class IngestionModule { }
