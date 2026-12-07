import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { HttpAccessTokensGateway } from './http-access-tokens-gateway';

function setUp(): { gateway: HttpAccessTokensGateway; http: HttpTestingController } {
  TestBed.configureTestingModule({
    providers: [HttpAccessTokensGateway, provideHttpClient(), provideHttpClientTesting()],
  });
  return {
    gateway: TestBed.inject(HttpAccessTokensGateway),
    http: TestBed.inject(HttpTestingController),
  };
}

describe('HttpAccessTokensGateway', () => {
  it('lists the tokens from the API', () => {
    const { gateway, http } = setUp();
    let names: string[] = [];

    gateway.list().subscribe((tokens) => (names = tokens.map((token) => token.name)));
    http
      .expectOne({ method: 'GET', url: '/api/access-tokens' })
      .flush([{ id: 't1', name: 'OpenBot', createdAt: '2026-12-06T12:00:00Z' }]);

    expect(names).toEqual(['OpenBot']);
    http.verify();
  });

  it('creates a token with the given name and returns its secret', () => {
    const { gateway, http } = setUp();
    let secret = '';

    gateway.create('OpenBot').subscribe((created) => (secret = created.token));
    const request = http.expectOne({ method: 'POST', url: '/api/access-tokens' });
    request.flush({ id: 't1', name: 'OpenBot', createdAt: '', token: 'orbit_pat_abc' });

    expect([request.request.body, secret]).toEqual([{ name: 'OpenBot' }, 'orbit_pat_abc']);
    http.verify();
  });

  it('revokes a token by id', () => {
    const { gateway, http } = setUp();
    let done = false;

    gateway.revoke('t1').subscribe(() => (done = true));
    http.expectOne({ method: 'DELETE', url: '/api/access-tokens/t1' }).flush(null);

    expect(done).toBe(true);
    http.verify();
  });
});
