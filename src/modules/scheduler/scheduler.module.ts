import { Module } from '@nestjs/common';
import { ScheduleModule as NestScheduleModule } from '@nestjs/schedule';
import { SchedulerService } from './scheduler.service';
import { AnalyticsModule } from '../analytics/analytics.module';
import { DatabaseModule } from '../database/database.module';

@Module({
    imports: [NestScheduleModule.forRoot(), AnalyticsModule, DatabaseModule],
    providers: [SchedulerService],
    exports: [SchedulerService],
})
export class SchedulerModule { }
