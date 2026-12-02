import { safeFetch } from './ssrf.js';
import * as dns from 'dns/promises';
import fetch from 'node-fetch';

jest.mock('dns/promises', () => ({ resolve4: jest.fn(), resolve6: jest.fn() }));
jest.mock('node-fetch', () => ({ __esModule: true, default: jest.fn() }), { virtual: true });

describe('safe outbound fetch', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    (dns.resolve4 as jest.Mock).mockResolvedValue(['8.8.8.8']);
    (dns.resolve6 as jest.Mock).mockResolvedValue([]);
  });

  it('pins the validated DNS address in the connection agent', async () => {
    (fetch as unknown as jest.Mock).mockResolvedValue({ status: 200, body: [], headers: { get: () => null } });
    await safeFetch('https://example.com/feed');
    const agent = (fetch as unknown as jest.Mock).mock.calls[0][1].agent;
    const result = await new Promise(resolve => agent.options.lookup('example.com', {}, (_error: unknown, address: string) => resolve(address)));
    expect(result).toBe('8.8.8.8');
    expect(dns.resolve4).toHaveBeenCalledTimes(1);
  });

  it('rejects a redirect to a private address before making another request', async () => {
    (fetch as unknown as jest.Mock).mockResolvedValue({ status: 302, headers: { get: () => 'http://169.254.169.254/' } });
    await expect(safeFetch('https://example.com/')).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('rejects hostnames resolving to a private address', async () => {
    (dns.resolve4 as jest.Mock).mockResolvedValue(['127.0.0.1']);
    await expect(safeFetch('https://example.com/')).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each(['0.0.0.0', '224.0.0.1', '::1', '::ffff:127.0.0.1'])('rejects non-public literal %s', async (address) => {
    const host = address.includes(':') ? `[${address}]` : address;
    await expect(safeFetch(`http://${host}/`)).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('stops when streamed content exceeds the configured size', async () => {
    (fetch as unknown as jest.Mock).mockResolvedValue({
      status: 200, headers: { get: () => null }, body: [Buffer.from('1234'), Buffer.from('5678')],
    });
    await expect(safeFetch('https://example.com/', { maxSize: 6 })).rejects.toMatchObject({ reason: 'Size limit exceeded' });
  });

  it('preserves UTF-8 characters split across chunks', async () => {
    const bytes = Buffer.from('日本語');
    (fetch as unknown as jest.Mock).mockResolvedValue({
      status: 200, headers: { get: () => null }, body: [bytes.subarray(0, 2), bytes.subarray(2)],
    });
    await expect(safeFetch('https://example.com/')).resolves.toMatchObject({ body: '日本語' });
  });
});
