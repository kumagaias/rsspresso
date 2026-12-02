/**
 * SSRF (Server-Side Request Forgery) Protection
 * 
 * Prevents Lambda from accessing:
 * - Private IP ranges (10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16)
 * - Loopback addresses (127.0.0.0/8, ::1)
 * - Link-local addresses (169.254.0.0/16) - AWS metadata service!
 * - IPv6 private ranges
 * 
 * All user-provided URLs must go through this validation.
 */

import * as ipaddr from 'ipaddr.js';
import * as dns from 'dns/promises';
import * as http from 'node:http';
import * as https from 'node:https';
import { isIP } from 'node:net';
import fetch, { Response } from 'node-fetch';

const BLOCKED_IP_RANGES = [
  // IPv4 private ranges
  { cidr: '10.0.0.0/8', reason: 'Private network' },
  { cidr: '172.16.0.0/12', reason: 'Private network' },
  { cidr: '192.168.0.0/16', reason: 'Private network' },
  
  // IPv4 loopback
  { cidr: '127.0.0.0/8', reason: 'Loopback' },
  
  // IPv4 link-local (AWS metadata!)
  { cidr: '169.254.0.0/16', reason: 'Link-local (metadata service)' },
  
  // IPv6 loopback
  { cidr: '::1/128', reason: 'IPv6 loopback' },
  
  // IPv6 private
  { cidr: 'fc00::/7', reason: 'IPv6 private' },
  
  // IPv6 link-local
  { cidr: 'fe80::/10', reason: 'IPv6 link-local' },
];

const ALLOWED_PROTOCOLS = ['http:', 'https:'];
const ALLOWED_PORTS = [80, 443];
const MAX_RESPONSE_SIZE = 10 * 1024 * 1024; // 10MB
const MAX_REDIRECTS = 5;
const FETCH_TIMEOUT = 15000; // 15 seconds

export class SSRFError extends Error {
  constructor(message: string, public reason: string) {
    super(message);
    this.name = 'SSRFError';
  }
}

/**
 * Check if an IP address is in blocked ranges
 */
function isBlockedIP(ip: string): { blocked: boolean; reason?: string } {
  try {
    let addr = ipaddr.parse(ip);
    if (addr instanceof ipaddr.IPv6 && addr.isIPv4MappedAddress()) {
      addr = addr.toIPv4Address();
    }
    if (addr.range() !== 'unicast') {
      return { blocked: true, reason: 'Non-public address' };
    }
    
    for (const { cidr, reason } of BLOCKED_IP_RANGES) {
      const [rangeAddr, prefixLength] = cidr.split('/');
      const range = ipaddr.parse(rangeAddr);
      
      if (addr.kind() === range.kind()) {
        const rangeCIDR = ipaddr.parseCIDR(cidr);
        if (addr.match(rangeCIDR)) {
          return { blocked: true, reason };
        }
      }
    }
    
    return { blocked: false };
  } catch (error) {
    // If parsing fails, block it to be safe
    return { blocked: true, reason: 'Invalid IP address' };
  }
}

/**
 * Resolve hostname to IPs and check if any are blocked
 */
async function checkHostname(hostname: string): Promise<string> {
  try {
    const literal = hostname.replace(/^\[|\]$/g, '');
    if (isIP(literal)) {
      const result = isBlockedIP(literal);
      if (result.blocked) throw new SSRFError('Blocked IP address', result.reason || 'Blocked address');
      return literal;
    }
    // Resolve both IPv4 and IPv6
    const promises = [
      dns.resolve4(hostname).catch(() => []),
      dns.resolve6(hostname).catch(() => []),
    ];
    
    const [ipv4, ipv6] = await Promise.all(promises);
    const allIPs = [...ipv4, ...ipv6];
    
    if (allIPs.length === 0) {
      throw new SSRFError(`Could not resolve hostname: ${hostname}`, 'DNS resolution failed');
    }
    
    for (const ip of allIPs) {
      const { blocked, reason } = isBlockedIP(ip);
      if (blocked) {
        throw new SSRFError(
          `Blocked IP ${ip} for hostname ${hostname}: ${reason}`,
          reason!
        );
      }
    }
    return allIPs[0];
  } catch (error) {
    if (error instanceof SSRFError) {
      throw error;
    }
    throw new SSRFError(`DNS error for ${hostname}: ${error}`, 'DNS error');
  }
}

/**
 * Validate URL before fetching
 */
function validateURL(url: string): URL {
  let parsed: URL;
  
  try {
    parsed = new URL(url);
  } catch (error) {
    throw new SSRFError(`Invalid URL: ${url}`, 'Invalid URL');
  }
  
  // Check protocol
  if (!ALLOWED_PROTOCOLS.includes(parsed.protocol)) {
    throw new SSRFError(
      `Protocol ${parsed.protocol} not allowed`,
      'Invalid protocol'
    );
  }

  if (parsed.username || parsed.password) {
    throw new SSRFError('Credentials are not allowed in URLs', 'Invalid URL');
  }
  
  // Check port
  const port = parsed.port ? parseInt(parsed.port, 10) : (parsed.protocol === 'https:' ? 443 : 80);
  if (!ALLOWED_PORTS.includes(port)) {
    throw new SSRFError(`Port ${port} not allowed`, 'Invalid port');
  }
  
  // Check for direct IP addresses in hostname
  if (parsed.hostname.match(/^\d+\.\d+\.\d+\.\d+$/)) {
    // Direct IPv4 - check it immediately
    const { blocked, reason } = isBlockedIP(parsed.hostname);
    if (blocked) {
      throw new SSRFError(`Blocked IP in URL: ${reason}`, reason!);
    }
  }
  
  return parsed;
}

export interface SafeFetchOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  followRedirects?: boolean;
  timeout?: number;
  maxSize?: number;
}

export interface SafeFetchResult {
  response: Response;
  body: string;
  finalUrl: string;
  redirectCount: number;
  permanentRedirect: boolean;
}

/**
 * Safe fetch with SSRF protection
 * 
 * - Validates URL
 * - Resolves DNS and checks IPs
 * - Follows redirects with re-validation
 * - Enforces size limits and timeouts
 */
export async function safeFetch(
  url: string,
  options: SafeFetchOptions = {}
): Promise<SafeFetchResult> {
  const {
    method = 'GET',
    headers = {},
    body,
    followRedirects = true,
    timeout = FETCH_TIMEOUT,
    maxSize = MAX_RESPONSE_SIZE,
  } = options;
  
  let currentUrl = url;
  let redirectCount = 0;
  let permanentRedirect = false;
  
  // User-Agent for all requests
  const defaultHeaders = {
    'User-Agent': 'rsspresso/1.0 (+https://rsspresso.kumagaias.com/bot)',
    ...headers,
  };
  
  while (redirectCount <= MAX_REDIRECTS) {
    // Validate URL
    const parsed = validateURL(currentUrl);
    
    // Check hostname DNS -> IP
    const address = await checkHostname(parsed.hostname);
    const lookup: import('node:net').LookupFunction = (_hostname, options, callback) => {
      const family = isIP(address) as 4 | 6;
      if (typeof options === 'object' && options.all) callback(null, [{ address, family }]);
      else callback(null, address, family);
    };
    const agent = parsed.protocol === 'https:' ? new https.Agent({ lookup }) : new http.Agent({ lookup });
    
    // Fetch with timeout
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);
    
    try {
      const response = await fetch(currentUrl, {
        method,
        headers: defaultHeaders,
        body,
        signal: controller.signal,
        redirect: 'manual', // Handle redirects manually
        agent,
      });
      
      // Check for redirects
      if (followRedirects && [301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get('location');
        if (!location) {
          throw new SSRFError('Redirect without Location header', 'Invalid redirect');
        }
        
        // Resolve relative redirects
        const nextUrl = new URL(location, currentUrl).href;
        
        // Check if permanent redirect
        if (response.status === 301 || response.status === 308) {
          permanentRedirect = true;
        }
        
        redirectCount++;
        if (redirectCount > MAX_REDIRECTS) {
          throw new SSRFError('Too many redirects', 'Redirect limit exceeded');
        }
        
        // Validate redirect target (recursive check)
        currentUrl = nextUrl;
        clearTimeout(timeoutId);
        agent.destroy();
        continue;
      }
      
      // Not a redirect - read body
      const chunks: Buffer[] = [];
      let size = 0;
      
      for await (const chunk of response.body as any) {
        size += chunk.length;
        if (size > maxSize) {
          throw new SSRFError('Response too large', 'Size limit exceeded');
        }
        chunks.push(Buffer.from(chunk));
      }
      
      clearTimeout(timeoutId);
      agent.destroy();
      return {
        response,
        body: Buffer.concat(chunks).toString('utf8'),
        finalUrl: currentUrl,
        redirectCount,
        permanentRedirect,
      };
    } catch (error: any) {
      clearTimeout(timeoutId);
      agent.destroy();
      
      if (error.name === 'AbortError') {
        throw new SSRFError('Request timeout', 'Timeout');
      }
      
      if (error instanceof SSRFError) {
        throw error;
      }
      
      throw new SSRFError(`Fetch error: ${error.message}`, 'Network error');
    }
  }
  
  throw new SSRFError('Unexpected redirect loop', 'Redirect error');
}

/**
 * Normalize URL for deduplication
 */
export function normalizeURL(url: string): string {
  try {
    const parsed = new URL(url);
    
    // Lowercase hostname
    parsed.hostname = parsed.hostname.toLowerCase();
    
    // Remove default ports
    if (
      (parsed.protocol === 'http:' && parsed.port === '80') ||
      (parsed.protocol === 'https:' && parsed.port === '443')
    ) {
      parsed.port = '';
    }
    
    // Remove fragment
    parsed.hash = '';
    
    // Sort query parameters
    const params = new URLSearchParams(parsed.search);
    const sortedParams = new URLSearchParams(
      Array.from(params.entries()).sort((a, b) => a[0].localeCompare(b[0]))
    );
    parsed.search = sortedParams.toString();
    
    return parsed.href;
  } catch {
    return url; // Return as-is if parsing fails
  }
}
