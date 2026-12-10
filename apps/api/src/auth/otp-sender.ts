import { Logger } from '@nestjs/common';

/** Delivers sign-in codes. The SMS/WhatsApp gateway arrives with phase 3. */
export interface OtpSender {
  send(phoneNumber: string, code: string): Promise<void>;
}

/**
 * Development and test sender: prints the code to the API log and keeps the
 * last code per number so automated tests can sign in.
 */
export class DevOtpSender implements OtpSender {
  private readonly logger = new Logger('OTP');
  readonly lastCodes = new Map<string, string>();

  async send(phoneNumber: string, code: string): Promise<void> {
    this.lastCodes.set(phoneNumber, code);
    this.logger.log(`Sign-in code for ${phoneNumber}: ${code}`);
  }
}

/** Production placeholder until a DLT-registered SMS gateway is connected. */
export class UnconfiguredOtpSender implements OtpSender {
  async send(): Promise<void> {
    throw new Error(
      'No SMS gateway is configured, so sign-in codes cannot be sent',
    );
  }
}
