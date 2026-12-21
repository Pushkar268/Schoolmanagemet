import { Logger } from '@nestjs/common';

/** Delivers account emails (password reset links). */
export interface MailSender {
  sendPasswordReset(email: string, name: string, url: string): Promise<void>;
}

/**
 * Development and test sender: prints the reset link to the API log (see
 * `docker compose logs api`) and keeps the last link per address for tests.
 */
export class DevMailSender implements MailSender {
  private readonly logger = new Logger('Mail');
  readonly lastResetLinks = new Map<string, string>();

  async sendPasswordReset(email: string, _name: string, url: string) {
    this.lastResetLinks.set(email, url);
    this.logger.log(`Password reset link for ${email}: ${url}`);
  }
}

/**
 * Production placeholder until an email provider is connected. It logs that
 * a reset was asked for, never the link, so nobody can take over an account
 * from the logs. The person still sees "check your email".
 */
export class UnconfiguredMailSender implements MailSender {
  private readonly logger = new Logger('Mail');

  async sendPasswordReset(email: string) {
    this.logger.warn(
      `Password reset asked for ${email}, but no email provider is configured`,
    );
  }
}
