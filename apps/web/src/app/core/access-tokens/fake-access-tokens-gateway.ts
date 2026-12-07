import { Provider } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';
import { AccessToken, AccessTokensGateway, CreatedAccessToken } from './access-tokens-gateway';

/**
 * Binds the access tokens port to a fake, for specs of screens that show the header.
 * @example TestBed.configureTestingModule({ providers: [provideFakeAccessTokensGateway()] })
 */
export function provideFakeAccessTokensGateway(): Provider {
  return { provide: AccessTokensGateway, useValue: new FakeAccessTokensGateway() };
}

/** Test double answering synchronously; set `failure` to make the next calls fail. */
export class FakeAccessTokensGateway extends AccessTokensGateway {
  failure: unknown;
  private readonly tokens: AccessToken[] = [];
  private created = 0;

  override list(): Observable<readonly AccessToken[]> {
    return this.answer([...this.tokens]);
  }

  override create(name: string): Observable<CreatedAccessToken> {
    if (this.failure !== undefined) return throwError(() => this.failure);
    this.created++;
    const token = { id: `t${this.created}`, name, createdAt: '2026-12-06T12:00:00Z' };
    this.tokens.push(token);
    return of({ ...token, token: `orbit_pat_secret-${this.created}` });
  }

  override revoke(id: string): Observable<void> {
    if (this.failure !== undefined) return throwError(() => this.failure);
    this.tokens.splice(
      this.tokens.findIndex((token) => token.id === id),
      1,
    );
    return of(undefined);
  }

  private answer<TValue>(value: TValue): Observable<TValue> {
    return this.failure === undefined ? of(value) : throwError(() => this.failure);
  }
}
