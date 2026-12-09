import 'dotenv/config';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { checkProductionConfig } from './config/production-check.js';

async function bootstrap() {
  const logger = new Logger('Bootstrap');

  // Production'da xavfli sozlamalar bilan ishga tushmaymiz
  const report = checkProductionConfig(process.env);
  for (const w of report.warnings) logger.warn(w);
  if (report.errors.length > 0) {
    for (const e of report.errors) logger.error(e);
    throw new Error(`Production sozlamalari xavfli (${report.errors.length} ta xato). Yuqoridagi xabarlarni ko‘ring.`);
  }

  const app = await NestFactory.create(AppModule);
  configureApp(app);
  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
