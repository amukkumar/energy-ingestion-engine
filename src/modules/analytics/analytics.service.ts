import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { PerformanceSummaryDto } from '../../dto';

@Injectable()
export class AnalyticsService {
    private readonly logger = new Logger(AnalyticsService.name);

    constructor(private dataSource: DataSource) { }

    /**
     * Get 24-hour performance summary for a vehicle
     * Uses materialized view for optimized query performance (no full table scan)
     */
    async getPerformanceSummary(
        vehicleId: string,
        hours: number = 24,
    ): Promise<PerformanceSummaryDto> {
        const startTime = Date.now();

        try {
            // Query materialized view for pre-aggregated data
            const result = await this.dataSource.query(
                `
        SELECT 
          vehicle_id,
          SUM(reading_count) as reading_count,
          SUM(total_dc_delivered) as total_dc_delivered,
          AVG(avg_battery_temp) as avg_battery_temp,
          MIN(min_soc) as min_soc,
          MAX(max_soc) as max_soc,
          AVG(avg_soc) as avg_soc,
          SUM(total_ac_consumed) as total_ac_consumed,
          CASE 
            WHEN SUM(total_ac_consumed) > 0 THEN 
              SUM(total_dc_delivered) / SUM(total_ac_consumed)
            ELSE NULL 
          END as efficiency_ratio,
          MIN(day) as period_start,
          MAX(day) as period_end
        FROM vehicle_daily_summary
        WHERE vehicle_id = $1 
          AND day >= NOW() - INTERVAL '${hours} hours'
        GROUP BY vehicle_id
        `,
                [vehicleId],
            );

            if (!result || result.length === 0) {
                throw new NotFoundException(
                    `No data found for vehicle ${vehicleId} in the last ${hours} hours`,
                );
            }

            const data = result[0];
            const duration = Date.now() - startTime;

            this.logger.debug(
                `Analytics query for ${vehicleId} completed in ${duration}ms`,
            );

            return {
                vehicleId: data.vehicle_id,
                totalAcConsumed: parseFloat(data.total_ac_consumed) || 0,
                totalDcDelivered: parseFloat(data.total_dc_delivered) || 0,
                efficiencyRatio: parseFloat(data.efficiency_ratio) || 0,
                avgBatteryTemp: parseFloat(data.avg_battery_temp) || 0,
                minSoc: parseFloat(data.min_soc) || 0,
                maxSoc: parseFloat(data.max_soc) || 0,
                avgSoc: parseFloat(data.avg_soc) || 0,
                readingCount: parseInt(data.reading_count) || 0,
                periodStart: data.period_start?.toISOString() || new Date().toISOString(),
                periodEnd: data.period_end?.toISOString() || new Date().toISOString(),
            };
        } catch (error) {
            if (error instanceof NotFoundException) {
                throw error;
            }
            this.logger.error(
                `Failed to get performance summary: ${error.message}`,
                error.stack,
            );
            throw error;
        }
    }

    /**
     * Get efficiency analysis for all vehicles
     * Identifies vehicles with low efficiency (< 85%)
     */
    async getEfficiencyAnalysis(hours: number = 24): Promise<any[]> {
        try {
            const result = await this.dataSource.query(
                `
        SELECT 
          vehicle_id,
          SUM(total_dc_delivered) as total_dc_delivered,
          SUM(total_ac_consumed) as total_ac_consumed,
          CASE 
            WHEN SUM(total_ac_consumed) > 0 THEN 
              SUM(total_dc_delivered) / SUM(total_ac_consumed)
            ELSE NULL 
          END as efficiency_ratio,
          AVG(avg_battery_temp) as avg_battery_temp
        FROM vehicle_daily_summary
        WHERE day >= NOW() - INTERVAL '${hours} hours'
        GROUP BY vehicle_id
        HAVING CASE 
          WHEN SUM(total_ac_consumed) > 0 THEN 
            SUM(total_dc_delivered) / SUM(total_ac_consumed)
          ELSE NULL 
        END < 0.85
        ORDER BY efficiency_ratio ASC
        `,
            );

            return result.map((row) => ({
                vehicleId: row.vehicle_id,
                totalDcDelivered: parseFloat(row.total_dc_delivered),
                totalAcConsumed: parseFloat(row.total_ac_consumed),
                efficiencyRatio: parseFloat(row.efficiency_ratio),
                avgBatteryTemp: parseFloat(row.avg_battery_temp),
                status: 'WARNING: Efficiency below 85%',
            }));
        } catch (error) {
            this.logger.error(
                `Failed to get efficiency analysis: ${error.message}`,
                error.stack,
            );
            throw error;
        }
    }

    /**
     * Refresh materialized view
     * Should be called periodically (e.g., every 5 minutes via cron)
     */
    async refreshAnalyticsView(): Promise<void> {
        const startTime = Date.now();

        try {
            await this.dataSource.query('SELECT refresh_analytics_view()');

            const duration = Date.now() - startTime;
            this.logger.log(`Materialized view refreshed in ${duration}ms`);
        } catch (error) {
            this.logger.error(
                `Failed to refresh materialized view: ${error.message}`,
                error.stack,
            );
            throw error;
        }
    }
}
