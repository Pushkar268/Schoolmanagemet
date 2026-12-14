import { Module } from '@nestjs/common';
import { AttendanceController } from '../attendance/attendance.controller.js';
import { AttendanceService } from '../attendance/attendance.service.js';
import { ExamsController } from '../exams/exams.controller.js';
import { ExamsService } from '../exams/exams.service.js';
import { MyController } from '../my/my.controller.js';
import { TimetableController } from '../timetable/timetable.controller.js';
import { TimetableService } from '../timetable/timetable.service.js';
import { AcademicsController } from './academics.controller.js';

/**
 * Academics (ADR-007): subjects and teachers, attendance, timetable, exams
 * and the student and parent views. One Nest module; each area keeps its own
 * folder.
 */
@Module({
  controllers: [
    AcademicsController,
    AttendanceController,
    TimetableController,
    ExamsController,
    MyController,
  ],
  providers: [AttendanceService, TimetableService, ExamsService],
})
export class AcademicsModule {}
