import { execFile } from 'node:child_process';
import { constants as fsConstants } from 'node:fs';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import JSZip from 'jszip';

const execFileAsync = promisify(execFile);

export const DEFAULT_HOST = '127.0.0.1';
export const DEFAULT_PORT = 3001;
export const MAX_PDF_BYTES = 25 * 1024 * 1024; // 25 MB
export const OMR_TIMEOUT_MS = 180_000; // 3 minutes

export const ALLOWED_ORIGINS = new Set([
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
  'https://jafcalvente.github.io',
]);

export function isAllowedOrigin(origin) {
  if (!origin) return true; // Non-browser clients (curl, local tests without Origin header)
  return ALLOWED_ORIGINS.has(origin);
}

export function isPdfBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 5) return false;
  return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
}

/**
 * Parses an optional page-range header like "1-7" or "1, 3-5" into safe
 * Audiveris `-sheets` CLI tokens (e.g. ["1-7"] or ["1", "3-5"]).
 * Returns:
 *   - null when empty/unset
 *   - string[] when valid
 *   - throws Error with statusCode=400 when malformed
 */
export function parseSheetRangeHeader(raw) {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'string') {
    const err = new Error('El rango de páginas PDF no es válido.');
    err.statusCode = 400;
    throw err;
  }
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (!/^[0-9,\-\s]+$/.test(trimmed)) {
    const err = new Error(
      'Rango de páginas inválido. Usa solo números, comas y guiones (por ejemplo: 1-7 o 1, 3-5).',
    );
    err.statusCode = 400;
    throw err;
  }

  const parts = trimmed
    .split(/[\s,]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const tokens = [];
  for (const part of parts) {
    if (/^\d+$/.test(part)) {
      const n = Number.parseInt(part, 10);
      if (n < 1 || n > 500) {
        const err = new Error('Cada número de página debe estar entre 1 y 500.');
        err.statusCode = 400;
        throw err;
      }
      tokens.push(String(n));
    } else if (/^(\d+)-(\d+)$/.test(part)) {
      const [, startStr, endStr] = part.match(/^(\d+)-(\d+)$/);
      const start = Number.parseInt(startStr, 10);
      const end = Number.parseInt(endStr, 10);
      if (start < 1 || end < 1 || start > end || end > 500) {
        const err = new Error(`Rango de páginas inválido: "${part}".`);
        err.statusCode = 400;
        throw err;
      }
      tokens.push(`${start}-${end}`);
    } else {
      const err = new Error(`Token de rango de páginas inválido: "${part}".`);
      err.statusCode = 400;
      throw err;
    }
  }

  return tokens.length > 0 ? tokens : null;
}

/**
 * Inspects an `.omr` ZIP archive produced by Audiveris and classifies which
 * sheets contain recognized musical systems vs non-music cover/copyright pages.
 */
export async function inspectOmrValidSheets(omrSource) {
  const buffer = Buffer.isBuffer(omrSource) ? omrSource : await fs.readFile(omrSource);
  const zip = await JSZip.loadAsync(buffer);

  const sheetMap = new Map();
  for (const [entryName, entry] of Object.entries(zip.files)) {
    if (entry.dir) continue;
    const match = entryName.match(/(?:^|\/)sheet#(\d+)\/sheet#(\d+)\.xml$/i);
    if (match) {
      const num = Number.parseInt(match[1], 10);
      if (Number.isFinite(num)) {
        sheetMap.set(num, entry);
      }
    }
  }

  const totalSheets = Array.from(sheetMap.keys()).sort((a, b) => a - b);
  const validSheets = [];
  const skippedSheets = [];

  for (const num of totalSheets) {
    const entry = sheetMap.get(num);
    const xml = await entry.async('text');
    const hasMusicalStructure =
      /<system\b/i.test(xml) ||
      /<staff\b/i.test(xml) ||
      /step="(?:PAGE|RHYTHMS|SCORE)"/i.test(xml);
    const hasOnlyFailedStep =
      /No regularly spaced lines found/i.test(xml) ||
      (/<sheet\b/i.test(xml) && !hasMusicalStructure);

    if (hasMusicalStructure && !hasOnlyFailedStep) {
      validSheets.push(num);
    } else {
      skippedSheets.push(num);
    }
  }

  return { totalSheets, validSheets, skippedSheets };
}

function getCandidateAudiverisPaths() {
  const envPath = process.env.AUDIVERIS_BIN;
  const home = os.homedir();
  const candidates = [];
  if (envPath) candidates.push(envPath);
  candidates.push(
    '/Applications/Audiveris.app/Contents/MacOS/Audiveris',
    path.join(home, 'Applications', 'Audiveris.app', 'Contents', 'MacOS', 'Audiveris'),
    '/usr/local/bin/audiveris',
    '/opt/homebrew/bin/audiveris',
  );
  return candidates;
}

export async function findAudiverisBinary() {
  for (const candidate of getCandidateAudiverisPaths()) {
    try {
      await fs.access(candidate, fsConstants.X_OK);
      return candidate;
    } catch {
      // Try next candidate
    }
  }
  return null;
}

function applyCorsHeaders(req, res) {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Filename, X-Sheets');
    res.setHeader(
      'Access-Control-Expose-Headers',
      'X-Omr-Engine, X-Omr-Duration-Ms, X-Omr-Skipped-Sheets, Content-Disposition',
    );
    // Required by Chrome Private Network Access when https://jafcalvente.github.io calls http://127.0.0.1:3001
    res.setHeader('Access-Control-Allow-Private-Network', 'true');
  }
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(body);
}

function readRequestBuffer(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let aborted = false;

    req.on('data', (chunk) => {
      if (aborted) return;
      total += chunk.length;
      if (total > maxBytes) {
        aborted = true;
        const err = new Error('El archivo PDF supera el límite máximo de 25 MB.');
        err.statusCode = 413;
        reject(err);
        req.resume();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (!aborted) resolve(Buffer.concat(chunks));
    });

    req.on('error', (err) => {
      if (!aborted) reject(err);
    });
  });
}

async function collectFilesByExt(dir, exts) {
  const results = [];
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return results;
  }
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const nested = await collectFilesByExt(fullPath, exts);
      results.push(...nested);
    } else if (entry.isFile()) {
      const lower = entry.name.toLowerCase();
      if (exts.some((ext) => lower.endsWith(ext))) {
        const stat = await fs.stat(fullPath);
        results.push({ path: fullPath, name: entry.name, size: stat.size });
      }
    }
  }
  return results;
}

function sanitizeBaseName(rawName) {
  if (!rawName || typeof rawName !== 'string') return 'score';
  const base = rawName.replace(/\.pdf$/i, '');
  const clean = base.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 64);
  return clean || 'score';
}

function formatAudiverisError(err) {
  if (err && err.killed) {
    return 'El análisis del PDF superó el tiempo máximo (3 minutos). Prueba indicando solo las páginas con partitura (ej. 1-7).';
  }
  const raw = err instanceof Error ? err.message : String(err ?? 'Error desconocido.');
  const cleanedLines = raw
    .split('\n')
    .map((line) => line.trim())
    .filter(
      (line) =>
        line.length > 0 &&
        !line.startsWith('Picked up JAVA_TOOL_OPTIONS:') &&
        !line.startsWith('Command failed:'),
    );
  const summary = cleanedLines.slice(-3).join(' · ');
  return summary || 'Audiveris no pudo procesar este PDF.';
}

async function runAudiveris(binPath, args) {
  return execFileAsync(binPath, args, {
    timeout: OMR_TIMEOUT_MS,
    maxBuffer: 16 * 1024 * 1024,
    env: {
      ...process.env,
      JAVA_TOOL_OPTIONS: [
        process.env.JAVA_TOOL_OPTIONS ?? '',
        '-Djava.awt.headless=true',
      ]
        .join(' ')
        .trim(),
    },
  });
}

function pickBestMusicXml(outputs) {
  outputs.sort((a, b) => {
    const aMxl = a.name.toLowerCase().endsWith('.mxl') ? 1 : 0;
    const bMxl = b.name.toLowerCase().endsWith('.mxl') ? 1 : 0;
    if (aMxl !== bMxl) return bMxl - aMxl;
    return b.size - a.size;
  });
  return outputs[0] ?? null;
}

export function createOmrServer(options = {}) {
  const resolveBinary = options.findBinary ?? findAudiverisBinary;

  return http.createServer(async (req, res) => {
    const origin = req.headers.origin;
    if (!isAllowedOrigin(origin)) {
      sendJson(res, 403, { error: 'Origen no autorizado.' });
      return;
    }

    applyCorsHeaders(req, res);

    const url = new URL(req.url ?? '/', `http://${DEFAULT_HOST}:${DEFAULT_PORT}`);

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }

    if (req.method === 'GET' && url.pathname === '/api/health') {
      const binPath = await resolveBinary();
      sendJson(res, 200, {
        ok: true,
        engine: 'audiveris',
        available: Boolean(binPath),
        binPath,
      });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/omr') {
      const binPath = await resolveBinary();
      if (!binPath) {
        sendJson(res, 503, {
          error:
            'Audiveris no está instalado o no se encontró el ejecutable en este Mac.',
        });
        return;
      }

      let requestedSheets = null;
      try {
        requestedSheets = parseSheetRangeHeader(req.headers['x-sheets']);
      } catch (err) {
        sendJson(res, 400, {
          error: err instanceof Error ? err.message : 'Rango de páginas inválido.',
        });
        return;
      }

      let bodyBuffer;
      try {
        bodyBuffer = await readRequestBuffer(req, MAX_PDF_BYTES);
      } catch (err) {
        const status = err && err.statusCode === 413 ? 413 : 400;
        sendJson(res, status, {
          error: err instanceof Error ? err.message : 'Error leyendo el archivo PDF.',
        });
        return;
      }

      if (!isPdfBuffer(bodyBuffer)) {
        sendJson(res, 400, {
          error: 'El archivo recibido no es un PDF válido (falta cabecera %PDF-).',
        });
        return;
      }

      const rawFilename = req.headers['x-filename'];
      const decodedFilename =
        typeof rawFilename === 'string'
          ? (() => {
              try {
                return decodeURIComponent(rawFilename);
              } catch {
                return rawFilename;
              }
            })()
          : 'score.pdf';
      const baseName = sanitizeBaseName(decodedFilename);

      let tempDir = null;
      const startedAt = Date.now();
      let skippedSheets = [];

      try {
        tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'piaknow-omr-'));
        const inputPdfPath = path.join(tempDir, `${baseName}.pdf`);
        const outDir1 = path.join(tempDir, 'out1');
        await fs.mkdir(outDir1, { recursive: true });
        await fs.writeFile(inputPdfPath, bodyBuffer);

        const pass1Args = [
          '-batch',
          ...(requestedSheets ? ['-sheets', ...requestedSheets] : []),
          '-export',
          '-output',
          outDir1,
          inputPdfPath,
        ];

        let pass1Error = null;
        try {
          await runAudiveris(binPath, pass1Args);
        } catch (err) {
          pass1Error = err;
        }

        let outputs = await collectFilesByExt(outDir1, ['.mxl', '.musicxml', '.xml']);

        // Automatic recovery for PDFs containing non-music cover/copyright pages
        if (outputs.length === 0 && !requestedSheets) {
          const omrFiles = await collectFilesByExt(outDir1, ['.omr']);
          if (omrFiles.length > 0) {
            const omrPath = omrFiles[0].path;
            const inspection = await inspectOmrValidSheets(omrPath);

            if (inspection.validSheets.length > 0 && inspection.skippedSheets.length > 0) {
              skippedSheets = inspection.skippedSheets;
              const sheetTokens = inspection.validSheets.map(String);

              // Pass 2a (fast): try exporting only valid sheets from the already-transcribed .omr
              const outDir2 = path.join(tempDir, 'out2');
              await fs.mkdir(outDir2, { recursive: true });
              try {
                await runAudiveris(binPath, [
                  '-batch',
                  '-sheets',
                  ...sheetTokens,
                  '-export',
                  '-output',
                  outDir2,
                  omrPath,
                ]);
                outputs = await collectFilesByExt(outDir2, ['.mxl', '.musicxml', '.xml']);
              } catch {
                outputs = [];
              }

              // Pass 2b (guaranteed fallback): re-run directly on input PDF excluding invalid pages
              if (outputs.length === 0) {
                const outDir3 = path.join(tempDir, 'out3');
                await fs.mkdir(outDir3, { recursive: true });
                try {
                  await runAudiveris(binPath, [
                    '-batch',
                    '-sheets',
                    ...sheetTokens,
                    '-export',
                    '-output',
                    outDir3,
                    inputPdfPath,
                  ]);
                  outputs = await collectFilesByExt(outDir3, ['.mxl', '.musicxml', '.xml']);
                } catch (err) {
                  pass1Error = err;
                }
              }
            } else if (inspection.totalSheets.length > 0 && inspection.validSheets.length === 0) {
              sendJson(res, 422, {
                error:
                  'No se detectaron pentagramas en ninguna página de este PDF. Verifica que sea una partitura impresa legible.',
              });
              return;
            }
          }
        }

        const chosen = pickBestMusicXml(outputs);
        if (!chosen) {
          if (pass1Error) {
            sendJson(res, 500, {
              error: `Error al convertir PDF: ${formatAudiverisError(pass1Error)}`,
            });
          } else {
            sendJson(res, 422, {
              error:
                'Audiveris no pudo extraer ninguna partitura MusicXML legible de este PDF. Prueba indicando el rango exacto de páginas con música (ej. 1-7).',
            });
          }
          return;
        }

        const fileBytes = await fs.readFile(chosen.path);
        const durationMs = Date.now() - startedAt;
        const isMxl = chosen.name.toLowerCase().endsWith('.mxl');

        res.statusCode = 200;
        res.setHeader(
          'Content-Type',
          isMxl
            ? 'application/vnd.recordare.musicxml'
            : 'application/xml; charset=utf-8',
        );
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${baseName}.${isMxl ? 'mxl' : 'musicxml'}"`,
        );
        res.setHeader('X-Omr-Engine', 'audiveris');
        res.setHeader('X-Omr-Duration-Ms', String(durationMs));
        if (skippedSheets.length > 0) {
          res.setHeader('X-Omr-Skipped-Sheets', skippedSheets.join(','));
        }
        res.end(fileBytes);
      } catch (err) {
        sendJson(res, 500, {
          error: `Error al convertir PDF: ${formatAudiverisError(err)}`,
        });
      } finally {
        if (tempDir) {
          await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
        }
      }
      return;
    }

    sendJson(res, 404, { error: 'Ruta no encontrada.' });
  });
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  const port = Number.parseInt(process.env.OMR_PORT ?? String(DEFAULT_PORT), 10) || DEFAULT_PORT;
  const server = createOmrServer();
  server.listen(port, DEFAULT_HOST, async () => {
    const binPath = await findAudiverisBinary();
    console.log(`[PiaKnow OMR] Escuchando solo en http://${DEFAULT_HOST}:${port}`);
    console.log(
      binPath
        ? `[PiaKnow OMR] Audiveris detectado en: ${binPath}`
        : '[PiaKnow OMR] AVISO: No se encontró Audiveris. Instálalo en /Applications/Audiveris.app',
    );
  });
}
