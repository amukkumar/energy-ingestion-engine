import { Test, TestingModule } from '@nestjs/testing';
import { IngestionService } from './ingestion.service';
import { Repository, DataSource } from 'typeorm';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
    MeterStatus,
    VehicleStatus,
    MeterTelemetry,
    VehicleTelemetry,
} from '../../entities';

describe('IngestionService', () => {
    let service: IngestionService;
    let meterStatusRepo: Repository<MeterStatus>;
    let vehicleStatusRepo: Repository<VehicleStatus>;
    let meterTelemetryRepo: Repository<MeterTelemetry>;
    let vehicleTelemetryRepo: Repository<VehicleTelemetry>;
    let dataSource: DataSource;

    const mockRepository = {
        insert: jest.fn(),
        upsert: jest.fn(),
        find: jest.fn(),
    };

    const mockDataSource = {
        query: jest.fn(),
        createQueryRunner: jest.fn(() => ({
            connect: jest.fn(),
            startTransaction: jest.fn(),
            commitTransaction: jest.fn(),
            rollbackTransaction: jest.fn(),
            release: jest.fn(),
            manager: {
                insert: jest.fn(),
                upsert: jest.fn(),
            },
        })),
    };

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                IngestionService,
                {
                    provide: getRepositoryToken(MeterStatus),
                    useValue: mockRepository,
                },
                {
                    provide: getRepositoryToken(VehicleStatus),
                    useValue: mockRepository,
                },
                {
                    provide: getRepositoryToken(MeterTelemetry),
                    useValue: mockRepository,
                },
                {
                    provide: getRepositoryToken(VehicleTelemetry),
                    useValue: mockRepository,
                },
                {
                    provide: DataSource,
                    useValue: mockDataSource,
                },
            ],
        }).compile();

        service = module.get<IngestionService>(IngestionService);
        meterStatusRepo = module.get<Repository<MeterStatus>>(
            getRepositoryToken(MeterStatus),
        );
        vehicleStatusRepo = module.get<Repository<VehicleStatus>>(
            getRepositoryToken(VehicleStatus),
        );
        meterTelemetryRepo = module.get<Repository<MeterTelemetry>>(
            getRepositoryToken(MeterTelemetry),
        );
        vehicleTelemetryRepo = module.get<Repository<VehicleTelemetry>>(
            getRepositoryToken(VehicleTelemetry),
        );
        dataSource = module.get<DataSource>(DataSource);
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    describe('ingestMeterData', () => {
        it('should successfully ingest meter telemetry', async () => {
            const dto = {
                meterId: 'METER-001',
                kwhConsumedAc: 45.5,
                voltage: 240.2,
                timestamp: '2026-02-09T00:30:00Z',
            };

            mockDataSource.query.mockResolvedValue(undefined);
            mockRepository.insert.mockResolvedValue({});
            mockRepository.upsert.mockResolvedValue({});

            const result = await service.ingestMeterData(dto);

            expect(result.success).toBe(true);
            expect(result.deviceId).toBe('METER-001');
            expect(mockRepository.insert).toHaveBeenCalled();
            expect(mockRepository.upsert).toHaveBeenCalled();
        });
    });

    describe('ingestVehicleData', () => {
        it('should successfully ingest vehicle telemetry', async () => {
            const dto = {
                vehicleId: 'EV-001',
                soc: 85.5,
                kwhDeliveredDc: 38.2,
                batteryTemp: 32.5,
                timestamp: '2026-02-09T00:30:00Z',
            };

            mockDataSource.query.mockResolvedValue(undefined);
            mockRepository.insert.mockResolvedValue({});
            mockRepository.upsert.mockResolvedValue({});

            const result = await service.ingestVehicleData(dto);

            expect(result.success).toBe(true);
            expect(result.deviceId).toBe('EV-001');
            expect(mockRepository.insert).toHaveBeenCalled();
            expect(mockRepository.upsert).toHaveBeenCalled();
        });
    });

    describe('ingestMeterDataBatch', () => {
        it('should successfully ingest batch of meter readings', async () => {
            const dto = {
                readings: [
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
            };

            mockDataSource.query.mockResolvedValue(undefined);
            const queryRunner = mockDataSource.createQueryRunner();
            queryRunner.manager.insert.mockResolvedValue({});
            queryRunner.manager.upsert.mockResolvedValue({});

            const result = await service.ingestMeterDataBatch(dto);

            expect(result.success).toBe(true);
            expect(result.totalRecords).toBe(2);
            expect(result.successCount).toBe(2);
            expect(result.failureCount).toBe(0);
        });

        it('should handle partial failures in batch ingestion', async () => {
            const dto = {
                readings: [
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
            };

            mockDataSource.query.mockResolvedValue(undefined);

            // Create a fresh query runner for this test
            let insertCallCount = 0;
            const queryRunner = {
                connect: jest.fn(),
                startTransaction: jest.fn(),
                commitTransaction: jest.fn(),
                rollbackTransaction: jest.fn(),
                release: jest.fn(),
                manager: {
                    insert: jest.fn().mockImplementation(() => {
                        insertCallCount++;
                        if (insertCallCount === 2) {
                            return Promise.reject(new Error('Database error'));
                        }
                        return Promise.resolve({});
                    }),
                    upsert: jest.fn().mockResolvedValue({}),
                },
            };

            mockDataSource.createQueryRunner.mockReturnValueOnce(queryRunner);

            const result = await service.ingestMeterDataBatch(dto);

            expect(result.totalRecords).toBe(2);
            expect(result.successCount).toBe(1);
            expect(result.failureCount).toBe(1);
            expect(result.errors).toBeDefined();
            expect(result.errors?.length).toBe(1);
        });
    });


    describe('getAllMeterStatus', () => {
        it('should return all meter statuses', async () => {
            const mockStatuses = [
                {
                    meterId: 'METER-001',
                    kwhConsumedAc: 45.5,
                    voltage: 240.2,
                    lastUpdated: new Date(),
                },
            ];

            mockRepository.find.mockResolvedValue(mockStatuses);

            const result = await service.getAllMeterStatus();

            expect(result).toEqual(mockStatuses);
            expect(mockRepository.find).toHaveBeenCalledWith({
                order: { lastUpdated: 'DESC' },
                take: 100,
            });
        });
    });
});
