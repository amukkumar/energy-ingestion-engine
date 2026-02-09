import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Enable CORS
  app.enableCors();

  // Global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // Swagger configuration
  const config = new DocumentBuilder()
    .setTitle('Energy Ingestion Engine API')
    .setDescription(
      'High-scale telemetry ingestion system for Smart Meters and EV Fleets. ' +
      'Handles 10,000+ devices with 60-second heartbeats (~14.4M records/day). ' +
      'Features hot/cold storage strategy, real-time analytics, and efficiency monitoring.',
    )
    .setVersion('1.0')
    .addTag('ingestion', 'Telemetry data ingestion endpoints for meters and vehicles')
    .addTag('analytics', 'Performance analytics and efficiency reporting')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document, {
    customSiteTitle: 'Energy Ingestion API',
    customCss: '.swagger-ui .topbar { display: none }',
  });

  const port = process.env.PORT ?? 3000;
  await app.listen(port);

  console.log(`\n🚀 Application is running on: http://localhost:${port}`);
  console.log(`📚 Swagger documentation: http://localhost:${port}/api/docs\n`);
}
bootstrap();
