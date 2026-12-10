import { Module } from '@nestjs/common';
import { AdmissionsService } from './admissions.service.js';
import { ApplicationsController } from './applications.controller.js';
import { EnquiriesController } from './enquiries.controller.js';

@Module({
  controllers: [EnquiriesController, ApplicationsController],
  providers: [AdmissionsService],
  exports: [AdmissionsService],
})
export class AdmissionsModule {}
