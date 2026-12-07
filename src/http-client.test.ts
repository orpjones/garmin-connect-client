import nock from 'nock';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { NotAuthenticatedError, SessionExpiredError } from './errors';
import { HttpClient } from './http-client';
import { DI_CLIENT_IDS } from './oauth-utils';
import type { PersistedSession } from './types';
import { GarminUrls } from './urls';

const urls = new GarminUrls();
const diAuthUrl = new URL(urls.DIAUTH_TOKEN_URL());

const session: PersistedSession = {
  oauth2Token: {
    access_token: 'stale-access',
    token_type: 'Bearer',
    expires_in: 3600,
    refresh_token: 'rt-revoked',
    refresh_token_expires_in: 7200,
  },
  diClientId: DI_CLIENT_IDS[0],
};

afterEach(() => nock.cleanAll());

describe('HttpClient token refresh', () => {
  it('surfaces SessionExpiredError to the caller when the refresh token is rejected', async () => {
    nock(urls.CONNECT_API).get('/some/endpoint').reply(401);
    nock(diAuthUrl.origin).post(diAuthUrl.pathname).reply(400, { error: 'invalid_grant' });

    const client = new HttpClient(urls, session);
    const onSessionUpdate = vi.fn();
    client.setSessionUpdateCallback(onSessionUpdate);

    const error = await client.get(`${urls.CONNECT_API}/some/endpoint`).catch((error_: unknown) => error_);

    expect(error).toBeInstanceOf(SessionExpiredError);
    expect(error).toBeInstanceOf(NotAuthenticatedError);
    expect(onSessionUpdate).not.toHaveBeenCalled();
  });

  it('retries the request with the new token after a successful refresh', async () => {
    nock(urls.CONNECT_API).get('/some/endpoint').reply(401);
    nock(diAuthUrl.origin)
      .post(diAuthUrl.pathname)
      .reply(200, { ...session.oauth2Token, access_token: 'fresh-access' });
    nock(urls.CONNECT_API)
      .get('/some/endpoint')
      .matchHeader('authorization', 'Bearer fresh-access')
      .reply(200, { ok: true });

    const client = new HttpClient(urls, session);
    const onSessionUpdate = vi.fn();
    client.setSessionUpdateCallback(onSessionUpdate);

    await expect(client.get(`${urls.CONNECT_API}/some/endpoint`)).resolves.toEqual({ ok: true });
    expect(onSessionUpdate).toHaveBeenCalledOnce();
  });
});
