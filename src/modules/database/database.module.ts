import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import {
    MeterStatus,
    VehicleStatus,
    MeterTelemetry,
    VehicleTelemetry,
} from '../../entities';

@Module({
    imports: [
        TypeOrmModule.forRootAsync({
            imports: [ConfigModule],
            useFactory: (configService: ConfigService) => ({
                type: 'postgres',
                host: configService.get('DB_HOST', 'localhost'),
                port: configService.get<number>('DB_PORT', 5432),
                username: configService.get('DB_USERNAME', 'energy_user'),
                password: configService.get('DB_PASSWORD', 'energy_pass'),
                database: configService.get('DB_DATABASE', 'energy_ingestion'),
                entities: [MeterStatus, VehicleStatus, MeterTelemetry, VehicleTelemetry],
                synchronize: false, // Use migrations in production
                logging: configService.get('NODE_ENV') === 'development',
                extra: {
                    max: 20, // Maximum pool size
                    idleTimeoutMillis: 30000,
                    connectionTimeoutMillis: 2000,
                },
            }),
            inject: [ConfigService],
        }),
    ],
})
export class DatabaseModule { }
