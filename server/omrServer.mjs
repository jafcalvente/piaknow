import { execFile } from 'node:child_process';
import { constants as fsConstants } from 'node:fs';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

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
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Filename');
    res.setHeader(
      'Access-Control-Expose-Headers',
      'X-Omr-Engine, X-Omr-Duration-Ms, Content-Disposition',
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

async function collectMusicXmlOutputs(dir) {
  const results = [];
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const nested = await collectMusicXmlOutputs(fullPath);
      results.push(...nested);
    } else if (entry.isFile()) {
      const lower = entry.name.toLowerCase();
      if (lower.endsWith('.mxl') || lower.endsWith('.musicxml') || lower.endsWith('.xml')) {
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
      try {
        tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'piaknow-omr-'));
        const inputPdfPath = path.join(tempDir, `${baseName}.pdf`);
        const outDir = path.join(tempDir, 'out');
        await fs.mkdir(outDir, { recursive: true });
        await fs.writeFile(inputPdfPath, bodyBuffer);

        await execFileAsync(
          binPath,
          ['-batch', '-export', '-output', outDir, inputPdfPath],
          {
            timeout: OMR_TIMEOUT_MS,
            maxBuffer: 16 * 1024 * 1024,
            env: {
              ...process.env,
              // Ensure headless JVM execution without Dock icon stealing focus on macOS
              JAVA_TOOL_OPTIONS: [
                process.env.JAVA_TOOL_OPTIONS ?? '',
                '-Djava.awt.headless=true',
              ]
                .join(' ')
                .trim(),
            },
          },
        );

        const outputs = await collectMusicXmlOutputs(outDir);
        if (outputs.length === 0) {
          sendJson(res, 422, {
            error:
              'Audiveris no pudo extraer ninguna partitura MusicXML legible de este PDF.',
          });
          return;
        }

        // Prefer .mxl files and choose the largest output (full score vs movement fragments)
        outputs.sort((a, b) => {
          const aMxl = a.name.toLowerCase().endsWith('.mxl') ? 1 : 0;
          const bMxl = b.name.toLowerCase().endsWith('.mxl') ? 1 : 0;
          if (aMxl !== bMxl) return bMxl - aMxl;
          return b.size - a.size;
        });

        const chosen = outputs[0];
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
        res.end(fileBytes);
      } catch (err) {
        const message =
          err && err.killed
            ? 'El análisis del PDF superó el tiempo máximo (3 minutos).'
            : err instanceof Error
              ? err.message
              : 'Error ejecutando Audiveris.';
        sendJson(res, 500, { error: `Error al convertir PDF: ${message}` });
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
