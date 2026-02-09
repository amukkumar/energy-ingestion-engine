import { Controller, Get, Param, Query, ParseIntPipe, DefaultValuePipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam, ApiQuery } from '@nestjs/swagger';
import { AnalyticsService } from './analytics.service';
import { PerformanceSummaryDto } from '../../dto';

@ApiTags('analytics')
@Controller('v1/analytics')
export class AnalyticsController {
    constructor(private readonly analyticsService: AnalyticsService) { }

    @Get('performance/:vehicleId')
    @ApiOperation({
        summary: 'Get vehicle performance summary',
        description: 'Returns 24-hour performance metrics including energy consumption, efficiency ratio, and battery statistics. Uses optimized materialized views for fast query performance.',
    })
    @ApiParam({
        name: 'vehicleId',
        description: 'Unique vehicle identifier',
        example: 'EV-001',
    })
    @ApiQuery({
        name: 'hours',
        description: 'Number of hours to analyze (default: 24)',
        required: false,
        type: Number,
        example: 24,
    })
    @ApiResponse({
        status: 200,
        description: 'Performance summary retrieved successfully',
        type: PerformanceSummaryDto,
    })
    @ApiResponse({
        status: 404,
        description: 'No data found for the specified vehicle',
    })
    @ApiResponse({
        status: 500,
        description: 'Internal server error',
    })
    async getPerformance(
        @Param('vehicleId') vehicleId: string,
        @Query('hours', new DefaultValuePipe(24), ParseIntPipe) hours: number,
    ): Promise<PerformanceSummaryDto> {
        return this.analyticsService.getPerformanceSummary(vehicleId, hours);
    }

    @Get('efficiency/low')
    @ApiOperation({
        summary: 'Get vehicles with low efficiency',
        description: 'Returns list of vehicles with efficiency ratio below 85%, indicating potential hardware faults or energy leakage.',
    })
    @ApiQuery({
        name: 'hours',
        description: 'Number of hours to analyze (default: 24)',
        required: false,
        type: Number,
        example: 24,
    })
    @ApiResponse({
        status: 200,
        description: 'List of vehicles with low efficiency',
    })
    async getLowEfficiencyVehicles(
        @Query('hours', new DefaultValuePipe(24), ParseIntPipe) hours: number,
    ): Promise<any[]> {
        return this.analyticsService.getEfficiencyAnalysis(hours);
    }

    @Get('refresh')
    @ApiOperation({
        summary: 'Refresh analytics materialized view',
        description: 'Manually triggers a refresh of the pre-aggregated analytics data. Normally refreshed automatically every 5 minutes via scheduled job.',
    })
    @ApiResponse({
        status: 200,
        description: 'Materialized view refreshed successfully',
    })
    async refreshView(): Promise<{ message: string; duration: number }> {
        const startTime = Date.now();
        await this.analyticsService.refreshAnalyticsView();
        const duration = Date.now() - startTime;
        return {
            message: 'Analytics view refreshed successfully',
            duration,
        };
    }
}
