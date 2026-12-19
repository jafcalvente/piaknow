// @vitest-environment node
import type { AddressInfo } from 'node:net';
import JSZip from 'jszip';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createOmrServer,
  inspectOmrValidSheets,
  isAllowedOrigin,
  isPdfBuffer,
  parseSheetRangeHeader,
} from '../omrServer.mjs';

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

  it('parses valid page ranges and rejects malicious or invalid ones', () => {
    expect(parseSheetRangeHeader(undefined)).toBeNull();
    expect(parseSheetRangeHeader('   ')).toBeNull();
    expect(parseSheetRangeHeader('1-7')).toEqual(['1-7']);
    expect(parseSheetRangeHeader('1, 3-5, 8')).toEqual(['1', '3-5', '8']);
    expect(() => parseSheetRangeHeader('; rm -rf /')).toThrow();
    expect(() => parseSheetRangeHeader('7-2')).toThrow();
    expect(() => parseSheetRangeHeader('0')).toThrow();
  });

  it('classifies valid musical sheets vs non-music cover pages inside an .omr ZIP', async () => {
    const zip = new JSZip();
    zip.file(
      'sheet#1/sheet#1.xml',
      '<?xml version="1.0"?><sheet number="1"><page><system id="1"><staff id="1"/></system></page></sheet>',
    );
    zip.file(
      'sheet#2/sheet#2.xml',
      '<?xml version="1.0"?><sheet number="2"><page><system id="1"/></page></sheet>',
    );
    zip.file(
      'sheet#3/sheet#3.xml',
      '<?xml version="1.0"?><sheet number="3"><step name="SCALE"/><page/></sheet>',
    );
    const buffer = await zip.generateAsync({ type: 'nodebuffer' });

    const inspection = await inspectOmrValidSheets(buffer);
    expect(inspection.totalSheets).toEqual([1, 2, 3]);
    expect(inspection.validSheets).toEqual([1, 2]);
    expect(inspection.skippedSheets).toEqual([3]);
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

  it('allows X-Sheets in CORS preflight headers', async () => {
    const res = await fetch(`${baseUrl}/api/omr`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://jafcalvente.github.io',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type,x-filename,x-sheets',
      },
    });
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-headers')).toContain('X-Sheets');
    expect(res.headers.get('access-control-expose-headers')).toContain('X-Omr-Skipped-Sheets');
  });

  it('rejects requests from unauthorized origins with 403', async () => {
    const res = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://evil.example' },
    });
    expect(res.status).toBe(403);
  });

  it('rejects invalid X-Sheets header on POST /api/omr with 400', async () => {
    const res = await fetch(`${baseUrl}/api/omr`, {
      method: 'POST',
      headers: {
        Origin: 'http://localhost:5173',
        'Content-Type': 'application/pdf',
        'X-Sheets': '1;drop',
      },
      body: '%PDF-1.7\n',
    });
    expect(res.status).toBe(400);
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
