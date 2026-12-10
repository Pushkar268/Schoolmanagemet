import { Module } from '@nestjs/common';
import { SchoolAccessGuard } from './school-access.guard.js';
import { SchoolController } from './school.controller.js';

@Module({
  controllers: [SchoolController],
  providers: [SchoolAccessGuard],
})
export class SchoolModule {}
