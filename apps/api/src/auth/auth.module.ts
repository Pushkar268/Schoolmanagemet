import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { APP_CONFIG, type AppConfig } from '../config.js';
import { PrismaService } from '../database/prisma.service.js';
import { AUTH, OTP_SENDER, createAuth } from './auth.js';
import {
  DevOtpSender,
  UnconfiguredOtpSender,
  type OtpSender,
} from './otp-sender.js';
import { SessionGuard } from './session.guard.js';

@Global()
@Module({
  providers: [
    {
      provide: OTP_SENDER,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig): OtpSender =>
        config.NODE_ENV === 'production'
          ? new UnconfiguredOtpSender()
          : new DevOtpSender(),
    },
    {
      provide: AUTH,
      inject: [APP_CONFIG, PrismaService, OTP_SENDER],
      useFactory: createAuth,
    },
    // Every route needs a signed-in person unless marked @Public().
    { provide: APP_GUARD, useClass: SessionGuard },
  ],
  exports: [AUTH, OTP_SENDER],
})
export class AuthModule {}
