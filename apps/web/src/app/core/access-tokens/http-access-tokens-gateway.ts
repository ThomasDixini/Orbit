import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { AccessToken, AccessTokensGateway, CreatedAccessToken } from './access-tokens-gateway';

const ACCESS_TOKENS_URL = '/api/access-tokens';

/** Personal access tokens stored by the Orbit API. */
@Injectable()
export class HttpAccessTokensGateway extends AccessTokensGateway {
  private readonly httpClient = inject(HttpClient);

  override list(): Observable<readonly AccessToken[]> {
    return this.httpClient.get<readonly AccessToken[]>(ACCESS_TOKENS_URL);
  }

  override create(name: string): Observable<CreatedAccessToken> {
    return this.httpClient.post<CreatedAccessToken>(ACCESS_TOKENS_URL, { name });
  }

  override revoke(id: string): Observable<void> {
    return this.httpClient
      .delete(`${ACCESS_TOKENS_URL}/${encodeURIComponent(id)}`)
      .pipe(map(() => undefined));
  }
}
