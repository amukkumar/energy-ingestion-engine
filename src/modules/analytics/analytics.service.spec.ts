import { Test, TestingModule } from '@nestjs/testing';
import { AnalyticsService } from './analytics.service';
import { DataSource } from 'typeorm';
import { NotFoundException } from '@nestjs/common';

describe('AnalyticsService', () => {
    let service: AnalyticsService;
    let dataSource: DataSource;

    const mockDataSource = {
        query: jest.fn(),
    };

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                AnalyticsService,
                {
                    provide: DataSource,
                    useValue: mockDataSource,
                },
            ],
        }).compile();

        service = module.get<AnalyticsService>(AnalyticsService);
        dataSource = module.get<DataSource>(DataSource);
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    describe('getPerformanceSummary', () => {
        it('should return performance summary for a vehicle', async () => {
            const mockData = [
                {
                    vehicle_id: 'EV-001',
                    reading_count: 1440,
                    total_dc_delivered: 405.45,
                    avg_battery_temp: 31.2,
                    min_soc: 45.5,
                    max_soc: 95.2,
                    avg_soc: 72.3,
                    total_ac_consumed: 450.5,
                    efficiency_ratio: 0.9,
                    period_start: new Date('2026-02-08T00:30:00Z'),
                    period_end: new Date('2026-02-09T00:30:00Z'),
                },
            ];

            mockDataSource.query.mockResolvedValue(mockData);

            const result = await service.getPerformanceSummary('EV-001', 24);

            expect(result.vehicleId).toBe('EV-001');
            expect(result.totalAcConsumed).toBe(450.5);
            expect(result.totalDcDelivered).toBe(405.45);
            expect(result.efficiencyRatio).toBe(0.9);
            expect(result.readingCount).toBe(1440);
        });

        it('should throw NotFoundException when no data found', async () => {
            mockDataSource.query.mockResolvedValue([]);

            await expect(
                service.getPerformanceSummary('EV-999', 24),
            ).rejects.toThrow(NotFoundException);
        });

        it('should handle custom time ranges', async () => {
            const mockData = [
                {
                    vehicle_id: 'EV-001',
                    reading_count: 720,
                    total_dc_delivered: 200.0,
                    avg_battery_temp: 30.0,
                    min_soc: 50.0,
                    max_soc: 90.0,
                    avg_soc: 70.0,
                    total_ac_consumed: 220.0,
                    efficiency_ratio: 0.91,
                    period_start: new Date(),
                    period_end: new Date(),
                },
            ];

            mockDataSource.query.mockResolvedValue(mockData);

            const result = await service.getPerformanceSummary('EV-001', 12);

            expect(result.readingCount).toBe(720);
            expect(mockDataSource.query).toHaveBeenCalledWith(
                expect.stringContaining('12 hours'),
                ['EV-001'],
            );
        });
    });

    describe('getEfficiencyAnalysis', () => {
        it('should return vehicles with low efficiency', async () => {
            const mockData = [
                {
                    vehicle_id: 'EV-001',
                    total_dc_delivered: 340.0,
                    total_ac_consumed: 425.0,
                    efficiency_ratio: 0.8,
                    avg_battery_temp: 35.0,
                },
                {
                    vehicle_id: 'EV-002',
                    total_dc_delivered: 300.0,
                    total_ac_consumed: 400.0,
                    efficiency_ratio: 0.75,
                    avg_battery_temp: 36.5,
                },
            ];

            mockDataSource.query.mockResolvedValue(mockData);

            const result = await service.getEfficiencyAnalysis(24);

            expect(result).toHaveLength(2);
            expect(result[0].vehicleId).toBe('EV-001');
            expect(result[0].efficiencyRatio).toBe(0.8);
            expect(result[0].status).toBe('WARNING: Efficiency below 85%');
        });

        it('should return empty array when no low efficiency vehicles', async () => {
            mockDataSource.query.mockResolvedValue([]);

            const result = await service.getEfficiencyAnalysis(24);

            expect(result).toEqual([]);
        });
    });

    describe('refreshAnalyticsView', () => {
        it('should successfully refresh materialized view', async () => {
            mockDataSource.query.mockResolvedValue(undefined);

            await expect(service.refreshAnalyticsView()).resolves.not.toThrow();

            expect(mockDataSource.query).toHaveBeenCalledWith(
                'SELECT refresh_analytics_view()',
            );
        });

        it('should handle refresh errors', async () => {
            mockDataSource.query.mockRejectedValue(new Error('Database error'));

            await expect(service.refreshAnalyticsView()).rejects.toThrow(
                'Database error',
            );
        });
    });
});
