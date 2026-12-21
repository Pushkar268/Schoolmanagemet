import { Module } from '@nestjs/common';
import { PlatformController } from './platform.controller.js';
import { SupportStaffController } from './support-staff.controller.js';

@Module({ controllers: [PlatformController, SupportStaffController] })
export class PlatformModule {}
