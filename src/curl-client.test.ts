import { afterEach, describe, expect, it, vi } from 'vitest';

const curlGet = vi.fn();
vi.mock('node-libcurl-ja3', () => ({
  Browser: { Chrome: 'chrome' },
  curly: { impersonate: () => ({ get: curlGet, post: curlGet }) },
}));

const { CurlClient } = await import('./curl-client');

afterEach(() => curlGet.mockReset());

function ok() {
  curlGet.mockResolvedValue({ statusCode: 200, data: Buffer.from('ok'), headers: [] });
}

describe('CurlClient DNS pinning', () => {
  it('passes no resolve option when no resolver is configured', async () => {
    ok();
    const client = new CurlClient();
    await client.get('https://sso.garmin.com/sso/embed');
    expect(curlGet.mock.calls[0][1]).not.toHaveProperty('resolve');
    client.close();
  });

  it('pins the request host and all pinned hosts up front', async () => {
    ok();
    const resolveHost = vi.fn(async (host: string) => (host === 'sso.garmin.com' ? ['1.1.1.1'] : ['2.2.2.2']));
    const client = new CurlClient(undefined, { resolveHost, pinnedHosts: ['sso.garmin.com', 'connect.garmin.com'] });
    await client.get('https://sso.garmin.com/sso/embed');
    expect(curlGet.mock.calls[0][1].resolve).toEqual([
      'sso.garmin.com:443:1.1.1.1',
      'sso.garmin.com:80:1.1.1.1',
      'connect.garmin.com:443:2.2.2.2',
      'connect.garmin.com:80:2.2.2.2',
    ]);
    client.close();
  });

  it('caches lookups across requests on the same client', async () => {
    ok();
    const resolveHost = vi.fn(async () => ['1.1.1.1']);
    const client = new CurlClient(undefined, { resolveHost, pinnedHosts: ['sso.garmin.com'] });
    await client.get('https://sso.garmin.com/a');
    await client.post('https://sso.garmin.com/b', 'x=1');
    expect(resolveHost).toHaveBeenCalledTimes(1);
    client.close();
  });

  it('omits the resolve option when every lookup fails', async () => {
    ok();
    const client = new CurlClient(undefined, {
      resolveHost: async () => {
        throw new Error('ENOTFOUND');
      },
    });
    await client.get('https://sso.garmin.com/sso/embed');
    expect(curlGet.mock.calls[0][1]).not.toHaveProperty('resolve');
    client.close();
  });
});
