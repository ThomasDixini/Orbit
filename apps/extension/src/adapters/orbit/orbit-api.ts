/** Where Orbit runs and the token the user created in it. */
export interface OrbitAccess {
  readonly address: string;
  readonly token: string;
}

/**
 * Calls a route of Orbit's API as the user; the answer may be a refusal.
 * @example await callOrbit(access, 'GET', '/jobs')
 */
export function callOrbit(
  { address, token }: OrbitAccess,
  method: string,
  path: string,
  body?: object,
): Promise<Response> {
  return fetch(`${address.replace(/\/$/, '')}/api${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
}
