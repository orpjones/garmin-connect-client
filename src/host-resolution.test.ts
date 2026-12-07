import { describe, expect, it, vi } from 'vitest';

import { buildCurlResolveEntries, nodeHostResolver } from './host-resolution';

describe('buildCurlResolveEntries', () => {
  it('builds host:port:addresses entries for ports 443 and 80', async () => {
    const entries = await buildCurlResolveEntries(['sso.garmin.com'], async () => ['1.2.3.4', '5.6.7.8']);
    expect(entries).toEqual(['sso.garmin.com:443:1.2.3.4,5.6.7.8', 'sso.garmin.com:80:1.2.3.4,5.6.7.8']);
  });

  it('brackets IPv6 addresses', async () => {
    const entries = await buildCurlResolveEntries(['sso.garmin.com'], async () => ['2001:db8::1', '1.2.3.4']);
    expect(entries[0]).toBe('sso.garmin.com:443:[2001:db8::1],1.2.3.4');
  });

  it('dedupes hosts and resolves each once', async () => {
    const resolver = vi.fn(async () => ['1.2.3.4']);
    const entries = await buildCurlResolveEntries(['a.example', 'a.example', 'b.example'], resolver);
    expect(resolver).toHaveBeenCalledTimes(2);
    expect(entries).toHaveLength(4);
  });

  it('omits hosts whose lookup fails or returns nothing', async () => {
    const entries = await buildCurlResolveEntries(['bad.example', 'empty.example', 'ok.example'], async host => {
      if (host === 'bad.example') throw new Error('ENOTFOUND');
      return host === 'ok.example' ? ['1.2.3.4'] : [];
    });
    expect(entries).toEqual(['ok.example:443:1.2.3.4', 'ok.example:80:1.2.3.4']);
  });
});

describe('nodeHostResolver', () => {
  it('resolves localhost via the system resolver', async () => {
    const addresses = await nodeHostResolver('localhost');
    expect(addresses.length).toBeGreaterThan(0);
  });
});
