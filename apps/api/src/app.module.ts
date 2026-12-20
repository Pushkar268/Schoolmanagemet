import { Global, Module } from '@nestjs/common';
import { AcademicsModule } from './academics/academics.module.js';
import { AdmissionsModule } from './admissions/admissions.module.js';
import { AuditModule } from './audit/audit.module.js';
import { AuthModule } from './auth/auth.module.js';
import { APP_CONFIG, loadConfig } from './config.js';
import { DatabaseModule } from './database/database.module.js';
import { DocumentsModule } from './documents/documents.module.js';
import { FeesModule } from './fees/fees.module.js';
import { HealthController } from './health/health.controller.js';
import { MeController } from './me/me.controller.js';
import { PlatformModule } from './platform/platform.module.js';
import { SchoolModule } from './school/school.module.js';
import { SettingsModule } from './settings/settings.module.js';
import { SetupModule } from './setup/setup.module.js';
import { StorageModule } from './storage/storage.module.js';
import { StudentsModule } from './students/students.module.js';

@Global()
@Module({
  providers: [{ provide: APP_CONFIG, useFactory: () => loadConfig() }],
  exports: [APP_CONFIG],
})
class ConfigModule {}

/**
 * Root module. Each product module (admissions, fees, attendance, ...) gets
 * its own folder under src/ and is imported here.
 */
@Module({
  imports: [
    ConfigModule,
    DatabaseModule,
    AuthModule,
    AuditModule,
    StorageModule,
    SchoolModule,
    PlatformModule,
    SetupModule,
    AdmissionsModule,
    StudentsModule,
    DocumentsModule,
    FeesModule,
    AcademicsModule,
    SettingsModule,
  ],
  controllers: [HealthController, MeController],
})
export class AppModule {}
