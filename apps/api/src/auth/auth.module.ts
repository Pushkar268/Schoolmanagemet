import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { APP_CONFIG, type AppConfig } from '../config.js';
import { PrismaService } from '../database/prisma.service.js';
import { AUTH, MAIL_SENDER, OTP_SENDER, createAuth } from './auth.js';
import {
  DevMailSender,
  UnconfiguredMailSender,
  type MailSender,
} from './mail-sender.js';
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
      provide: MAIL_SENDER,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig): MailSender =>
        config.NODE_ENV === 'production'
          ? new UnconfiguredMailSender()
          : new DevMailSender(),
    },
    {
      provide: AUTH,
      inject: [APP_CONFIG, PrismaService, OTP_SENDER, MAIL_SENDER],
      useFactory: createAuth,
    },
    // Every route needs a signed-in person unless marked @Public().
    { provide: APP_GUARD, useClass: SessionGuard },
  ],
  exports: [AUTH, OTP_SENDER, MAIL_SENDER],
})
export class AuthModule {}
