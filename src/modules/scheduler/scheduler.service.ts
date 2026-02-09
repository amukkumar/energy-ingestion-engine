import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DataSource } from 'typeorm';
import { AnalyticsService } from '../analytics/analytics.service';

@Injectable()
export class SchedulerService {
    private readonly logger = new Logger(SchedulerService.name);

    constructor(
        private readonly analyticsService: AnalyticsService,
        private readonly dataSource: DataSource,
    ) { }

    /**
     * Refresh materialized view every 5 minutes
     * Ensures analytics queries have fresh data
     */
    @Cron(CronExpression.EVERY_5_MINUTES)
    async refreshMaterializedView() {
        this.logger.log('Starting scheduled materialized view refresh');
        try {
            await this.analyticsService.refreshAnalyticsView();
            this.logger.log('Materialized view refresh completed successfully');
        } catch (error) {
            this.logger.error(
                `Failed to refresh materialized view: ${error.message}`,
                error.stack,
            );
        }
    }

    /**
     * Create partitions for the next day at midnight
     * Ensures partitions exist before data arrives
     */
    @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
    async createNextDayPartitions() {
        this.logger.log('Creating partitions for tomorrow');
        try {
            const tomorrow = new Date();
            tomorrow.setDate(tomorrow.getDate() + 1);

            await this.dataSource.query(
                'SELECT create_partition_if_not_exists($1, $2::date)',
                ['meter_telemetry', tomorrow.toISOString().split('T')[0]],
            );

            await this.dataSource.query(
                'SELECT create_partition_if_not_exists($1, $2::date)',
                ['vehicle_telemetry', tomorrow.toISOString().split('T')[0]],
            );

            this.logger.log('Tomorrow\'s partitions created successfully');
        } catch (error) {
            this.logger.error(
                `Failed to create tomorrow's partitions: ${error.message}`,
                error.stack,
            );
        }
    }

    /**
     * Clean up old partitions every Sunday at 2 AM
     * Removes partitions older than 30 days to manage storage
     */
    @Cron('0 2 * * 0') // Every Sunday at 2 AM
    async cleanupOldPartitions() {
        this.logger.log('Starting cleanup of old partitions (>30 days)');
        try {
            const cutoffDate = new Date();
            cutoffDate.setDate(cutoffDate.getDate() - 30);

            // Get list of old partitions
            const oldPartitions = await this.dataSource.query(
                `
                SELECT tablename 
                FROM pg_tables 
                WHERE schemaname = 'public' 
                AND (tablename LIKE 'meter_telemetry_%' OR tablename LIKE 'vehicle_telemetry_%')
                AND tablename < $1
                ORDER BY tablename
                `,
                [
                    `meter_telemetry_${cutoffDate.toISOString().split('T')[0].replace(/-/g, '_')}`,
                ],
            );

            for (const partition of oldPartitions) {
                await this.dataSource.query(`DROP TABLE IF EXISTS ${partition.tablename}`);
                this.logger.log(`Dropped old partition: ${partition.tablename}`);
            }

            this.logger.log(
                `Cleanup completed: ${oldPartitions.length} partitions removed`,
            );
        } catch (error) {
            this.logger.error(
                `Failed to cleanup old partitions: ${error.message}`,
                error.stack,
            );
        }
    }
}
