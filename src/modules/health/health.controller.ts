import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import {
    HealthCheck,
    HealthCheckService,
    TypeOrmHealthIndicator,
    HealthCheckResult,
} from '@nestjs/terminus';

@ApiTags('health')
@Controller('health')
export class HealthController {
    constructor(
        private health: HealthCheckService,
        private db: TypeOrmHealthIndicator,
    ) { }

    @Get()
    @HealthCheck()
    @ApiOperation({
        summary: 'Overall system health check',
        description: 'Returns the health status of all system components including database connectivity.',
    })
    @ApiResponse({
        status: 200,
        description: 'System is healthy',
        schema: {
            example: {
                status: 'ok',
                info: {
                    database: {
                        status: 'up',
                    },
                },
                error: {},
                details: {
                    database: {
                        status: 'up',
                    },
                },
            },
        },
    })
    @ApiResponse({
        status: 503,
        description: 'System is unhealthy',
    })
    check(): Promise<HealthCheckResult> {
        return this.health.check([
            () => this.db.pingCheck('database', { timeout: 1500 }),
        ]);
    }

    @Get('ready')
    @HealthCheck()
    @ApiOperation({
        summary: 'Readiness probe',
        description: 'Kubernetes-compatible readiness probe. Returns 200 when the application is ready to accept traffic.',
    })
    @ApiResponse({
        status: 200,
        description: 'Application is ready',
    })
    @ApiResponse({
        status: 503,
        description: 'Application is not ready',
    })
    ready(): Promise<HealthCheckResult> {
        return this.health.check([
            () => this.db.pingCheck('database', { timeout: 1500 }),
        ]);
    }

    @Get('live')
    @HealthCheck()
    @ApiOperation({
        summary: 'Liveness probe',
        description: 'Kubernetes-compatible liveness probe. Returns 200 when the application is alive.',
    })
    @ApiResponse({
        status: 200,
        description: 'Application is alive',
    })
    liveness(): Promise<HealthCheckResult> {
        // Simple liveness check - just returns OK
        return this.health.check([]);
    }
}
