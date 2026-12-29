import { Observable } from 'rxjs';

/** A personal access token as listed: its secret is never shown again after creation. */
export interface AccessToken {
  readonly id: string;
  readonly name: string;
  readonly createdAt: string;
}

/** A token just created, with the secret a program sends as `Authorization: Bearer ...`. */
export interface CreatedAccessToken extends AccessToken {
  readonly token: string;
}

/**
 * Port to the personal access tokens that let a program (the browser extension, a script) use the job
 * tracker and the post writer for the user. `app.config.ts` binds it to the HTTP adapter and tests to a fake.
 */
export abstract class AccessTokensGateway {
  /** The user's tokens, oldest first. */
  abstract list(): Observable<readonly AccessToken[]>;

  /** Creates a token named after the program that will use it; the secret comes back only here. */
  abstract create(name: string): Observable<CreatedAccessToken>;

  /** Revokes the token: every request carrying it is rejected from then on. */
  abstract revoke(id: string): Observable<void>;
}
