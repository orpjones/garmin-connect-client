// Host resolution for the libcurl transport.
//
// node-libcurl-ja3 ships a statically-linked c-ares resolver that reads
// /etc/resolv.conf itself rather than going through the system resolver. In
// some environments (notably Docker's embedded DNS at 127.0.0.11, as used by
// Azure App Service Linux containers) c-ares fails to resolve hosts that Node's
// own resolver handles fine, and login dies with curl error 6.
//
// To avoid depending on c-ares, we resolve hostnames up front with a
// `HostResolver` (Node's `dns.lookup` by default) and hand the results to curl
// via CURLOPT_RESOLVE, which pre-populates curl's DNS cache.

import { promises as dns } from 'node:dns';
import { isIPv6 } from 'node:net';

import type { HostResolver } from './types';

// Default resolver: Node's `dns.lookup`, which uses getaddrinfo and therefore
// honours the OS resolver configuration (nsswitch, /etc/hosts, etc.).
export const nodeHostResolver: HostResolver = async hostname => {
  const results = await dns.lookup(hostname, { all: true });
  return results.map(result => result.address);
};

// Ports curl may connect on during the SSO flow (redirects can switch scheme).
const PINNED_PORTS = [443, 80] as const;

// Builds CURLOPT_RESOLVE entries (`host:port:addr1,addr2`) for the given hosts.
// Hosts whose lookup fails or returns nothing are omitted, so curl falls back
// to its own resolver for them.
export async function buildCurlResolveEntries(hostnames: Iterable<string>, resolver: HostResolver): Promise<string[]> {
  const unique = [...new Set(hostnames)];
  const perHost = await Promise.all(
    unique.map(async hostname => {
      let addresses: string[];
      try {
        addresses = await resolver(hostname);
      } catch {
        return [];
      }
      if (addresses.length === 0) {
        return [];
      }
      const formatted = addresses.map(address => (isIPv6(address) ? `[${address}]` : address)).join(',');
      return PINNED_PORTS.map(port => `${hostname}:${port}:${formatted}`);
    })
  );
  return perHost.flat();
}
