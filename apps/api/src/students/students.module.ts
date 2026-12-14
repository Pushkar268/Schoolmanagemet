import { Module } from '@nestjs/common';
import { AdmissionsModule } from '../admissions/admissions.module.js';
import { StudentSignInController } from './student-sign-in.controller.js';
import { StudentsController } from './students.controller.js';

@Module({
  imports: [AdmissionsModule],
  controllers: [StudentsController, StudentSignInController],
})
export class StudentsModule {}
