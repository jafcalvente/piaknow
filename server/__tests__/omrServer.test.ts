// @vitest-environment node
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createOmrServer, isAllowedOrigin, isPdfBuffer } from '../omrServer.mjs';

describe('omrServer', () => {
  let server: ReturnType<typeof createOmrServer>;
  let baseUrl = '';

  beforeAll(async () => {
    server = createOmrServer({
      findBinary: async () => '/Applications/Audiveris.app/Contents/MacOS/Audiveris',
    });
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', resolve);
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('validates CORS origin allowlist and PDF magic bytes', () => {
    expect(isAllowedOrigin('https://jafcalvente.github.io')).toBe(true);
    expect(isAllowedOrigin('http://localhost:5173')).toBe(true);
    expect(isAllowedOrigin('https://evil.example')).toBe(false);
    expect(isPdfBuffer(Buffer.from('%PDF-1.7\n'))).toBe(true);
    expect(isPdfBuffer(Buffer.from('not a pdf'))).toBe(false);
  });

  it('returns health status with CORS and Private Network Access headers for GitHub Pages', async () => {
    const res = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://jafcalvente.github.io' },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBe('https://jafcalvente.github.io');
    expect(res.headers.get('access-control-allow-private-network')).toBe('true');
    const json = (await res.json()) as { ok: boolean; available: boolean; engine: string };
    expect(json.ok).toBe(true);
    expect(json.available).toBe(true);
    expect(json.engine).toBe('audiveris');
  });

  it('rejects requests from unauthorized origins with 403', async () => {
    const res = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://evil.example' },
    });
    expect(res.status).toBe(403);
  });

  it('rejects non-PDF payloads on POST /api/omr with 400', async () => {
    const res = await fetch(`${baseUrl}/api/omr`, {
      method: 'POST',
      headers: {
        Origin: 'http://localhost:5173',
        'Content-Type': 'application/pdf',
      },
      body: 'hello world',
    });
    expect(res.status).toBe(400);
  });
});
