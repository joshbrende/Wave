import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class DisposableEmailService {
  constructor(private readonly config: ConfigService) {}

  async isDisposable(email: string): Promise<boolean> {
    const provider = this.config.get<string>('DISPOSABLE_EMAIL_PROVIDER') ?? 'noop';

    if (provider !== 'kickbox') {
      return false;
    }

    const domain = email.split('@')[1]?.trim().toLowerCase();
    if (!domain) {
      return false;
    }

    const response = await fetch(
      `https://open.kickbox.com/v1/disposable/${encodeURIComponent(domain)}`,
    );

    if (!response.ok) {
      return false;
    }

    const payload = (await response.json()) as { disposable?: boolean };
    return payload.disposable === true;
  }
}
