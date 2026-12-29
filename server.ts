import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, { type Request, type Response, type NextFunction } from 'express';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import multer from 'multer';

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

// Read public Firebase web projectId (no IAM needed for verifyIdToken)
const firebaseConfigPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
let firebaseProjectId = '';
if (fs.existsSync(firebaseConfigPath)) {
  try {
    const raw = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8')) as { projectId?: string };
    firebaseProjectId = raw.projectId || '';
  } catch {
    firebaseProjectId = '';
  }
}

if (firebaseProjectId && firebaseProjectId !== 'remixed-project-id') {
  const adminApp = getApps().length ? getApp() : initializeApp({ projectId: firebaseProjectId });
  void adminApp;
}

const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const VIDEO_EXTS = new Map<string, string>([
  ['.mp4', 'video/mp4'],
  ['.webm', 'video/webm'],
  ['.mov', 'video/quicktime'],
  ['.m4v', 'video/mp4'],
  ['.ogv', 'video/ogg'],
]);

const IMAGE_EXTS = new Map<string, string>([
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.png', 'image/png'],
  ['.webp', 'image/webp'],
]);

const ALLOWED_VIDEO_MIMES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-m4v',
  'video/ogg',
]);

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const SAFE_FILENAME_RE = /^[a-f0-9]{16}-[a-f0-9\-]{36}\.(mp4|webm|mov|m4v|ogv|jpg|jpeg|png|webp)$/;

function ownerHash(uid: string): string {
  return crypto.createHash('sha256').update(uid).digest('hex').slice(0, 16);
}

interface AuthedRequest extends Request {
  userUid?: string;
}

async function requireFirebaseUser(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!firebaseProjectId || firebaseProjectId === 'remixed-project-id') {
    res.status(503).json({ error: 'Autenticazione Firebase non configurata.' });
    return;
  }
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    res.status(401).json({ error: 'Accesso richiesto.' });
    return;
  }
  try {
    const decoded = await getAuth().verifyIdToken(match[1]);
    if (!decoded.uid) {
      res.status(401).json({ error: 'Token non valido.' });
      return;
    }
    req.userUid = decoded.uid;
    next();
  } catch {
    res.status(401).json({ error: 'Sessione scaduta o non valida. Accedi di nuovo.' });
  }
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (req: AuthedRequest, file, cb) => {
    const rawExt = path.extname(file.originalname || '').toLowerCase();
    const isVideo = VIDEO_EXTS.has(rawExt);
    const isImage = IMAGE_EXTS.has(rawExt);
    if (!isVideo && !isImage) {
      cb(new Error('Formato file non supportato.'), '');
      return;
    }
    const tag = ownerHash(req.userUid || 'anon');
    cb(null, `${tag}-${crypto.randomUUID()}${rawExt}`);
  },
});

const MAX_VIDEO_BYTES = 5 * 1024 * 1024 * 1024; // 5 GB safety ceiling for server disk stability
const MAX_IMAGE_BYTES = 6 * 1024 * 1024; // 6 MB max

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_VIDEO_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const okVideo = VIDEO_EXTS.has(ext) && ALLOWED_VIDEO_MIMES.has(file.mimetype);
    const okImage = IMAGE_EXTS.has(ext) && ALLOWED_IMAGE_MIMES.has(file.mimetype);
    if (okVideo || okImage) {
      cb(null, true);
      return;
    }
    cb(new Error('Usa solo video (MP4, WebM, MOV) o immagini (JPG, PNG, WebP).'));
  },
});

const app = express();
const server = http.createServer(app);

app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'TubePlay' });
});

const UPLOAD_TMP_DIR = path.resolve(UPLOAD_DIR, '.tmp');
fs.mkdirSync(UPLOAD_TMP_DIR, { recursive: true });

const CHUNK_SIZE = 2 * 1024 * 1024; // 2 MB chunks — well under Cloud Run / proxy body limits
const STALE_UPLOAD_MS = 2 * 60 * 60 * 1000; // 2 hours
const SAFE_UPLOAD_ID_RE = /^[a-f0-9]{16}-[a-f0-9\-]{36}$/;

interface UploadSessionMeta {
  uploadId: string;
  ownerTag: string;
  ext: string;
  kind: 'video' | 'image';
  totalSize: number;
  chunkSize: number;
  totalChunks: number;
  received: number[];
  createdAt: number;
}

function isAllowedUploadFile(filename: string, mimeType: string): { ext: string; kind: 'video' | 'image' } | null {
  const ext = path.extname(filename || '').toLowerCase();
  const normMime = (mimeType || '').toLowerCase().trim();
  if (VIDEO_EXTS.has(ext)) {
    if (!normMime || normMime === 'application/octet-stream' || ALLOWED_VIDEO_MIMES.has(normMime)) {
      return { ext, kind: 'video' };
    }
    return null;
  }
  if (IMAGE_EXTS.has(ext)) {
    if (!normMime || normMime === 'application/octet-stream' || ALLOWED_IMAGE_MIMES.has(normMime)) {
      return { ext, kind: 'image' };
    }
    return null;
  }
  return null;
}

function getTempPaths(uploadId: string): { metaPath: string; partPath: string } | null {
  if (!SAFE_UPLOAD_ID_RE.test(uploadId)) return null;
  const metaPath = path.resolve(UPLOAD_TMP_DIR, `${uploadId}.json`);
  const partPath = path.resolve(UPLOAD_TMP_DIR, `${uploadId}.part`);
  if (
    !metaPath.startsWith(UPLOAD_TMP_DIR + path.sep) ||
    !partPath.startsWith(UPLOAD_TMP_DIR + path.sep)
  ) {
    return null;
  }
  return { metaPath, partPath };
}

function cleanupUploadSession(uploadId: string): void {
  const paths = getTempPaths(uploadId);
  if (!paths) return;
  for (const p of [paths.metaPath, paths.partPath]) {
    try {
      if (fs.existsSync(p)) fs.unlinkSync(p);
    } catch {
      // ignore cleanup error
    }
  }
}

function cleanupStaleUploads(): void {
  try {
    const now = Date.now();
    for (const entry of fs.readdirSync(UPLOAD_TMP_DIR)) {
      const fullPath = path.resolve(UPLOAD_TMP_DIR, entry);
      if (!fullPath.startsWith(UPLOAD_TMP_DIR + path.sep)) continue;
      try {
        const stat = fs.statSync(fullPath);
        if (now - stat.mtimeMs > STALE_UPLOAD_MS) {
          fs.unlinkSync(fullPath);
        }
      } catch {
        // ignore single-file error
      }
    }
  } catch {
    // ignore scan error
  }
}

cleanupStaleUploads();
setInterval(cleanupStaleUploads, 30 * 60 * 1000).unref();

// Chunked upload: 1) Init (tiny JSON — validates token & file before sending bytes)
app.post('/api/uploads/init', requireFirebaseUser, (req: AuthedRequest, res: Response) => {
  const body = (req.body || {}) as {
    filename?: unknown;
    mimeType?: unknown;
    totalSize?: unknown;
  };
  const originalName = typeof body.filename === 'string' ? body.filename : '';
  const mimeType = typeof body.mimeType === 'string' ? body.mimeType : '';
  const totalSize = Number(body.totalSize);

  const check = isAllowedUploadFile(originalName, mimeType);
  if (!check) {
    res.status(400).json({ error: 'Usa solo video (MP4, WebM, MOV) o immagini (JPG, PNG, WebP).' });
    return;
  }
  if (!Number.isInteger(totalSize) || totalSize <= 0) {
    res.status(400).json({ error: 'Dimensione file non valida.' });
    return;
  }
  const maxBytes = check.kind === 'video' ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
  if (totalSize > maxBytes) {
    res.status(413).json({
      error:
        check.kind === 'video'
          ? 'Il video supera il limite massimo di sicurezza del server (5 GB).'
          : 'L’immagine deve pesare al massimo 6 MB.',
    });
    return;
  }

  const tag = ownerHash(req.userUid || '');
  const uploadId = `${tag}-${crypto.randomUUID()}`;
  const paths = getTempPaths(uploadId);
  if (!paths) {
    res.status(500).json({ error: 'Impossibile inizializzare il caricamento.' });
    return;
  }

  const totalChunks = Math.ceil(totalSize / CHUNK_SIZE);
  const meta: UploadSessionMeta = {
    uploadId,
    ownerTag: tag,
    ext: check.ext,
    kind: check.kind,
    totalSize,
    chunkSize: CHUNK_SIZE,
    totalChunks,
    received: [],
    createdAt: Date.now(),
  };

  try {
    fs.writeFileSync(paths.partPath, Buffer.alloc(0));
    fs.writeFileSync(paths.metaPath, JSON.stringify(meta));
  } catch {
    cleanupUploadSession(uploadId);
    res.status(500).json({ error: 'Errore spazio disco durante il caricamento.' });
    return;
  }

  res.status(201).json({
    uploadId,
    chunkSize: CHUNK_SIZE,
    totalChunks,
  });
});

// Chunked upload: 2) Send a single 2 MB raw binary chunk
app.post(
  '/api/uploads/:uploadId/chunk',
  requireFirebaseUser,
  express.raw({ type: 'application/octet-stream', limit: '3mb' }),
  (req: AuthedRequest, res: Response) => {
    const uploadId = String(req.params.uploadId || '');
    const paths = getTempPaths(uploadId);
    if (!paths) {
      res.status(400).json({ error: 'ID caricamento non valido.' });
      return;
    }
    const callerTag = ownerHash(req.userUid || '');
    if (!uploadId.startsWith(`${callerTag}-`)) {
      res.status(403).json({ error: 'Non hai il permesso di continuare questo caricamento.' });
      return;
    }
    if (!fs.existsSync(paths.metaPath) || !fs.existsSync(paths.partPath)) {
      res.status(404).json({ error: 'Sessione di caricamento scaduta. Riprova.' });
      return;
    }

    let meta: UploadSessionMeta;
    try {
      meta = JSON.parse(fs.readFileSync(paths.metaPath, 'utf8')) as UploadSessionMeta;
    } catch {
      res.status(500).json({ error: 'Sessione di caricamento danneggiata.' });
      return;
    }
    if (meta.ownerTag !== callerTag) {
      res.status(403).json({ error: 'Non hai il permesso di continuare questo caricamento.' });
      return;
    }

    const index = Number.parseInt(String(req.query.index ?? ''), 10);
    if (!Number.isInteger(index) || index < 0 || index >= meta.totalChunks) {
      res.status(400).json({ error: 'Indice blocco non valido.' });
      return;
    }

    const chunkBuf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const expectedOffset = index * meta.chunkSize;
    const expectedLen = Math.min(meta.chunkSize, meta.totalSize - expectedOffset);
    if (chunkBuf.length !== expectedLen) {
      res.status(400).json({ error: 'Blocco file incompleto o non valido.' });
      return;
    }

    try {
      const fd = fs.openSync(paths.partPath, 'r+');
      try {
        fs.writeSync(fd, chunkBuf, 0, chunkBuf.length, expectedOffset);
      } finally {
        fs.closeSync(fd);
      }
      if (!meta.received.includes(index)) {
        meta.received.push(index);
        fs.writeFileSync(paths.metaPath, JSON.stringify(meta));
      }
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code === 'ENOSPC') {
        cleanupUploadSession(uploadId);
        res.status(507).json({ error: 'Spazio sul server esaurito.' });
        return;
      }
      res.status(500).json({ error: 'Errore scrittura blocco sul server.' });
      return;
    }

    res.json({
      ok: true,
      index,
      receivedCount: meta.received.length,
      totalChunks: meta.totalChunks,
    });
  }
);

// Chunked upload: 3) Finalize & publish media file
app.post(
  '/api/uploads/:uploadId/complete',
  requireFirebaseUser,
  (req: AuthedRequest, res: Response) => {
    const uploadId = String(req.params.uploadId || '');
    const paths = getTempPaths(uploadId);
    if (!paths) {
      res.status(400).json({ error: 'ID caricamento non valido.' });
      return;
    }
    const callerTag = ownerHash(req.userUid || '');
    if (!uploadId.startsWith(`${callerTag}-`)) {
      res.status(403).json({ error: 'Non hai il permesso di completare questo caricamento.' });
      return;
    }
    if (!fs.existsSync(paths.metaPath) || !fs.existsSync(paths.partPath)) {
      res.status(404).json({ error: 'Sessione di caricamento scaduta. Riprova.' });
      return;
    }

    let meta: UploadSessionMeta;
    try {
      meta = JSON.parse(fs.readFileSync(paths.metaPath, 'utf8')) as UploadSessionMeta;
    } catch {
      res.status(500).json({ error: 'Sessione di caricamento danneggiata.' });
      return;
    }
    if (meta.ownerTag !== callerTag) {
      res.status(403).json({ error: 'Non hai il permesso di completare questo caricamento.' });
      return;
    }

    if (meta.received.length !== meta.totalChunks) {
      res.status(400).json({ error: 'Caricamento incompleto. Riprova.' });
      return;
    }
    const stat = fs.statSync(paths.partPath);
    if (stat.size !== meta.totalSize) {
      cleanupUploadSession(uploadId);
      res.status(400).json({ error: 'La dimensione del file non corrisponde.' });
      return;
    }

    const finalFilename = `${callerTag}-${crypto.randomUUID()}${meta.ext}`;
    if (!SAFE_FILENAME_RE.test(finalFilename)) {
      cleanupUploadSession(uploadId);
      res.status(500).json({ error: 'Errore nome file finale.' });
      return;
    }
    const finalPath = path.resolve(UPLOAD_DIR, finalFilename);
    if (!finalPath.startsWith(UPLOAD_DIR + path.sep)) {
      cleanupUploadSession(uploadId);
      res.status(500).json({ error: 'Percorso file non valido.' });
      return;
    }

    try {
      fs.renameSync(paths.partPath, finalPath);
      if (fs.existsSync(paths.metaPath)) fs.unlinkSync(paths.metaPath);
    } catch {
      cleanupUploadSession(uploadId);
      res.status(500).json({ error: 'Errore salvataggio finale del file.' });
      return;
    }

    res.status(201).json({
      url: `/api/media/${finalFilename}`,
      filename: finalFilename,
      size: meta.totalSize,
      kind: meta.kind,
    });
  }
);

// Chunked upload: 4) Cancel / cleanup
app.delete('/api/uploads/:uploadId', requireFirebaseUser, (req: AuthedRequest, res: Response) => {
  const uploadId = String(req.params.uploadId || '');
  if (!SAFE_UPLOAD_ID_RE.test(uploadId)) {
    res.status(400).json({ error: 'ID caricamento non valido.' });
    return;
  }
  const callerTag = ownerHash(req.userUid || '');
  if (!uploadId.startsWith(`${callerTag}-`)) {
    res.status(403).json({ error: 'Non hai il permesso di annullare questo caricamento.' });
    return;
  }
  cleanupUploadSession(uploadId);
  res.json({ ok: true });
});

app.post(
  '/api/upload-media',
  requireFirebaseUser,
  (req: AuthedRequest, res: Response) => {
    upload.single('file')(req, res, (err: unknown) => {
      if (err) {
        const isSizeErr =
          err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE';
        const message = isSizeErr
          ? 'Il file supera il limite massimo di sicurezza del server (5 GB).'
          : err instanceof Error
            ? err.message
            : 'Errore caricamento file.';
        res.status(isSizeErr ? 413 : 400).json({ error: message });
        return;
      }
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Nessun file selezionato.' });
        return;
      }
      const ext = path.extname(file.filename).toLowerCase();
      if (IMAGE_EXTS.has(ext) && file.size > MAX_IMAGE_BYTES) {
        try {
          fs.unlinkSync(path.join(UPLOAD_DIR, file.filename));
        } catch {
          // ignore cleanup error
        }
        res.status(413).json({ error: 'L’immagine deve pesare al massimo 6 MB.' });
        return;
      }
      res.status(201).json({
        url: `/api/media/${file.filename}`,
        filename: file.filename,
        size: file.size,
        kind: VIDEO_EXTS.has(ext) ? 'video' : 'image',
      });
    });
  }
);


app.get('/api/media/:filename', (req: Request, res: Response) => {
  const filename = String(req.params.filename || '');
  if (!SAFE_FILENAME_RE.test(filename)) {
    res.status(400).send('Nome file non valido');
    return;
  }
  const resolved = path.resolve(UPLOAD_DIR, filename);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).send('File non trovato');
    return;
  }

  const ext = path.extname(filename).toLowerCase();
  const contentType = VIDEO_EXTS.get(ext) || IMAGE_EXTS.get(ext) || 'application/octet-stream';
  const stat = fs.statSync(resolved);
  const fileSize = stat.size;

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', 'public, max-age=86400');

  if (VIDEO_EXTS.has(ext)) {
    const range = req.headers.range;
    res.setHeader('Accept-Ranges', 'bytes');
    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = Number.parseInt(parts[0], 10);
      const end = parts[1] ? Number.parseInt(parts[1], 10) : fileSize - 1;
      if (
        Number.isNaN(start) ||
        Number.isNaN(end) ||
        start < 0 ||
        end >= fileSize ||
        start > end
      ) {
        res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
        return;
      }
      const chunkSize = end - start + 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': contentType,
      });
      fs.createReadStream(resolved, { start, end }).pipe(res);
      return;
    }
  }

  res.setHeader('Content-Length', fileSize);
  fs.createReadStream(resolved).pipe(res);
});

app.delete('/api/media/:filename', requireFirebaseUser, (req: AuthedRequest, res: Response) => {
  const filename = String(req.params.filename || '');
  if (!SAFE_FILENAME_RE.test(filename)) {
    res.status(400).json({ error: 'Nome file non valido.' });
    return;
  }
  const expectedPrefix = `${ownerHash(req.userUid || '')}-`;
  if (!filename.startsWith(expectedPrefix)) {
    res.status(403).json({ error: 'Non hai il permesso di eliminare questo file.' });
    return;
  }
  const resolved = path.resolve(UPLOAD_DIR, filename);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep)) {
    res.status(400).json({ error: 'Percorso non valido.' });
    return;
  }
  if (fs.existsSync(resolved)) {
    try {
      fs.unlinkSync(resolved);
    } catch {
      res.status(500).json({ error: 'Errore eliminazione file.' });
      return;
    }
  }
  res.json({ ok: true });
});

async function startServer(): Promise<void> {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const enableHmr = process.env.DISABLE_HMR === 'false';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: enableHmr,
        watch: enableHmr ? {} : null,
        ws: {
          server,
          path: '/__vite_ws',
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`TubePlay server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
