import JSZip from 'jszip';
import type { ParsedScore } from '../types/music';
import { extractMusicXmlFromMxl } from './mxlLoader';

export const DEFAULT_OMR_URL = 'http://127.0.0.1:3001';

export interface OmrHealthStatus {
  online: boolean;
  available: boolean;
  engine: string | null;
}

export async function checkOmrHealth(
  baseUrl: string = DEFAULT_OMR_URL,
  timeoutMs: number = 2500,
): Promise<OmrHealthStatus> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${baseUrl}/api/health`, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!res.ok) {
      return { online: false, available: false, engine: null };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      available?: boolean;
      engine?: string;
    };
    return {
      online: Boolean(data.ok),
      available: Boolean(data.available),
      engine: data.engine ?? null,
    };
  } catch {
    return { online: false, available: false, engine: null };
  } finally {
    window.clearTimeout(timer);
  }
}

export interface ConvertPdfOptions {
  baseUrl?: string;
  sheets?: string;
}

export async function convertPdfViaLocalOmr(
  file: File,
  options: ConvertPdfOptions = {},
): Promise<{ xmlText: string; durationMs: number | null; skippedSheets: number[] }> {
  const baseUrl = options.baseUrl ?? DEFAULT_OMR_URL;
  const trimmedSheets = options.sheets?.trim() ?? '';
  const buffer = await file.arrayBuffer();
  const headers: Record<string, string> = {
    'Content-Type': 'application/pdf',
    'X-Filename': encodeURIComponent(file.name),
  };
  if (trimmedSheets) {
    headers['X-Sheets'] = trimmedSheets;
  }

  let res: Response;
  try {
    res = await fetch(`${baseUrl}/api/omr`, {
      method: 'POST',
      headers,
      body: buffer,
    });
  } catch {
    throw new Error(
      'No se puede conectar con el motor PDF local (127.0.0.1:3001). Ejecuta "npm run omr-server" en tu Mac e inténtalo de nuevo.',
    );
  }

  if (!res.ok) {
    let message = `El servidor OMR respondió con error (${res.status}).`;
    try {
      const payload = (await res.json()) as { error?: string };
      if (payload.error) message = payload.error;
    } catch {
      // Keep generic error message
    }
    throw new Error(message);
  }

  const durationHeader = res.headers.get('X-Omr-Duration-Ms');
  const durationMs = durationHeader ? Number.parseInt(durationHeader, 10) : null;
  const skippedHeader = res.headers.get('X-Omr-Skipped-Sheets') ?? '';
  const skippedSheets = skippedHeader
    .split(',')
    .map((s) => Number.parseInt(s.trim(), 10))
    .filter((n) => Number.isFinite(n) && n > 0);
  const contentType = (res.headers.get('Content-Type') ?? '').toLowerCase();
  const outBuffer = await res.arrayBuffer();

  // Compressed .mxl starts with PK\x03\x04
  const bytes = new Uint8Array(outBuffer);
  const isZip = bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;

  if (isZip || contentType.includes('recordare.musicxml')) {
    const xmlText = await extractMusicXmlFromMxl(outBuffer);
    return {
      xmlText,
      durationMs: Number.isFinite(durationMs) ? durationMs : null,
      skippedSheets,
    };
  }

  const decoder = new TextDecoder('utf-8');
  return {
    xmlText: decoder.decode(outBuffer),
    durationMs: Number.isFinite(durationMs) ? durationMs : null,
    skippedSheets,
  };
}

function sanitizeDownloadName(title: string): string {
  const cleaned = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return cleaned || 'piaknow_score';
}

/**
 * Packages the cleaned piano-only MusicXML inside a valid `.mxl` archive
 * so the user can save it once and reload it anytime 100% offline/client-side.
 */
export async function downloadCleanedMxl(score: ParsedScore): Promise<void> {
  const zip = new JSZip();
  const containerXml = `<?xml version="1.0" encoding="UTF-8"?>
<container>
  <rootfiles>
    <rootfile full-path="score.musicxml"/>
  </rootfiles>
</container>`;
  zip.file('META-INF/container.xml', containerXml);
  zip.file('score.musicxml', score.musicXml);

  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${sanitizeDownloadName(score.title)}.mxl`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
