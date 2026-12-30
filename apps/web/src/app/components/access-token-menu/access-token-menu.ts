import { ChangeDetectionStrategy, Component, ElementRef, inject, signal } from '@angular/core';
import {
  AccessToken,
  AccessTokensGateway,
  CreatedAccessToken,
} from '../../core/access-tokens/access-tokens-gateway';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { describeFailure } from '../../core/notices/notice-error-handler';
import { UserNotices } from '../../core/notices/user-notices';

/**
 * A header menu to create and revoke personal access tokens, which let a program such as the browser extension
 * use the job tracker and the post writer for the user. A new token's secret is shown once, right after it is created.
 */
@Component({
  selector: 'app-access-token-menu',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:click)': 'closeWhenOutside($event)', '(keydown.escape)': 'close()' },
  templateUrl: './access-token-menu.html',
  styleUrl: './access-token-menu.css',
})
export class AccessTokenMenu {
  private readonly accessTokens = inject(AccessTokensGateway);
  private readonly notices = inject(UserNotices);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly isOpen = signal(false);
  protected readonly isBusy = signal(false);
  protected readonly tokens = signal<readonly AccessToken[]>([]);
  protected readonly justCreated = signal<CreatedAccessToken | undefined>(undefined);
  protected readonly name = signal('');

  protected toggle(): void {
    if (this.isOpen()) {
      this.close();
      return;
    }
    this.isOpen.set(true);
    this.load();
  }

  protected close(): void {
    this.isOpen.set(false);
    this.justCreated.set(undefined);
  }

  protected closeWhenOutside(event: MouseEvent): void {
    const target = event.target;
    if (target instanceof Node && this.host.nativeElement.contains(target)) return;
    this.close();
  }

  protected create(): void {
    const name = this.name().trim();
    if (name === '') return;
    this.isBusy.set(true);
    this.accessTokens.create(name).subscribe({
      next: (created) => this.showCreated(created),
      error: (error: unknown) => this.fail(error),
    });
  }

  protected revoke(token: AccessToken): void {
    this.isBusy.set(true);
    this.accessTokens.revoke(token.id).subscribe({
      next: () => this.load(),
      error: (error: unknown) => this.fail(error),
    });
  }

  protected copy(secret: string): void {
    void navigator.clipboard?.writeText(secret);
  }

  private load(): void {
    this.isBusy.set(true);
    this.accessTokens.list().subscribe({
      next: (tokens) => {
        this.tokens.set(tokens);
        this.isBusy.set(false);
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  private showCreated(created: CreatedAccessToken): void {
    this.justCreated.set(created);
    this.name.set('');
    this.load();
  }

  private fail(error: unknown): void {
    this.isBusy.set(false);
    this.notices.show(describeFailure(error));
  }
}
