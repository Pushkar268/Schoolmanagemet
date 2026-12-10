import { Module } from '@nestjs/common';
import { AdmissionsModule } from '../admissions/admissions.module.js';
import { StudentsController } from './students.controller.js';

@Module({ imports: [AdmissionsModule], controllers: [StudentsController] })
export class StudentsModule {}
