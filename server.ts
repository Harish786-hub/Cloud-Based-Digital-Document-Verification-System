import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { getApps, getApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import type { DecodedIdToken } from 'firebase-admin/auth';
import {
  MAX_FILE_BYTES,
  isAuthorizedEmail,
  resolveSafeStoragePath,
  validateUploadedFile,
} from './server/fileValidator.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const UPLOAD_DIR = path.resolve(__dirname, 'private_uploads');
const META_PATH = path.resolve(UPLOAD_DIR, '_meta.json');
const DIST_DIR = path.resolve(__dirname, 'dist');
const FIREBASE_CONFIG_PATH = path.resolve(__dirname, 'firebase-applet-config.json');

const BOOTSTRAPPED_ADMIN_EMAIL = 'jharish78611@gmail.com';
const EXTRA_ADMIN_EMAILS = (process.env.ADMIN_EMAILS || '')
  .split(',')
  .map((item) => item.trim().toLowerCase())
  .filter(Boolean);
const ADMIN_ALLOWLIST = new Set([BOOTSTRAPPED_ADMIN_EMAIL, ...EXTRA_ADMIN_EMAILS]);

// Ensure private upload storage directory exists outside any static web root
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true, mode: 0o700 });
}

interface StoredFileMeta {
  docId: string;
  ownerUid: string;
  ownerEmail: string;
  storedName: string;
  displayName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  uploadedAt: string;
}

function readMetaStore(): Record<string, StoredFileMeta> {
  if (!fs.existsSync(META_PATH)) {
    return {};
  }
  try {
    const raw = fs.readFileSync(META_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, StoredFileMeta>) : {};
  } catch {
    return {};
  }
}

function writeMetaStore(store: Record<string, StoredFileMeta>): void {
  const tempPath = `${META_PATH}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(store, null, 2), { mode: 0o600 });
  fs.renameSync(tempPath, META_PATH);
}

// Initialize Firebase Admin ONLY for IAM-free ID token verification (projectId only)
let firebaseProjectId = '';
if (fs.existsSync(FIREBASE_CONFIG_PATH)) {
  const cfg = JSON.parse(fs.readFileSync(FIREBASE_CONFIG_PATH, 'utf8')) as {
    projectId?: string;
  };
  firebaseProjectId = cfg.projectId || '';
}

const adminApp = getApps().length
  ? getApp()
  : initializeApp(firebaseProjectId ? { projectId: firebaseProjectId } : undefined);
const adminAuth = getAuth(adminApp);

interface AuthenticatedRequest extends Request {
  authUser?: DecodedIdToken;
}

async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication token is required.' });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token is missing.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email_verified) {
      res.status(403).json({ error: 'A verified email address is required.' });
      return;
    }
    req.authUser = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

// Keep uploaded bytes in memory so we validate magic bytes & PDF safety BEFORE writing to disk
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_BYTES,
    files: 1,
    fields: 4,
  },
});

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Basic baseline security headers (no X-Frame-Options so AI Studio preview iframe works)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(express.json({ limit: '64kb' }));

// Verify current session and admin entitlement on the server
app.get('/api/session', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.authUser!;
  const isAdmin = isAuthorizedEmail(user.email, user.email_verified, ADMIN_ALLOWLIST);
  res.json({
    uid: user.uid,
    email: user.email || '',
    isAdmin,
  });
});

// Secure file upload endpoint (validates auth, size, extension, magic bytes, PDF active content)
app.post(
  '/api/documents',
  requireAuth,
  (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    upload.single('document')(req, res, (err: unknown) => {
      if (err) {
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          res.status(413).json({ error: 'File exceeds the 8 MB maximum upload size.' });
          return;
        }
        res.status(400).json({ error: 'Invalid file upload request.' });
        return;
      }
      next();
    });
  },
  (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'No document file was attached.' });
      return;
    }

    const validation = validateUploadedFile({
      buffer: file.buffer,
      originalName: file.originalname,
      declaredMime: file.mimetype,
    });

    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const docId = crypto.randomUUID();
    const storedName = `${docId}${validation.safeExt}`;

    let targetPath: string;
    try {
      targetPath = resolveSafeStoragePath(UPLOAD_DIR, storedName);
    } catch {
      res.status(400).json({ error: 'Invalid storage path.' });
      return;
    }

    try {
      fs.writeFileSync(targetPath, file.buffer, { mode: 0o600, flag: 'wx' });
      const metaStore = readMetaStore();
      metaStore[docId] = {
        docId,
        ownerUid: user.uid,
        ownerEmail: user.email || '',
        storedName,
        displayName: validation.displayName,
        mimeType: validation.mimeType,
        sizeBytes: validation.sizeBytes,
        sha256: validation.sha256,
        uploadedAt: new Date().toISOString(),
      };
      writeMetaStore(metaStore);
    } catch {
      if (fs.existsSync(targetPath)) {
        fs.unlinkSync(targetPath);
      }
      res.status(500).json({ error: 'Failed to save document securely.' });
      return;
    }

    res.status(201).json({
      docId,
      displayName: validation.displayName,
      mimeType: validation.mimeType,
      sizeBytes: validation.sizeBytes,
      sha256: validation.sha256,
    });
  }
);

// Authenticated, ownership-checked file streaming endpoint (never serves static directory)
app.get('/api/documents/:docId', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.authUser!;
  const docId = String(req.params.docId || '').trim();
  if (!/^[a-f0-9-]{36}$/.test(docId)) {
    res.status(400).json({ error: 'Invalid document ID.' });
    return;
  }

  const metaStore = readMetaStore();
  const record = metaStore[docId];
  if (!record) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }

  const isAdmin = isAuthorizedEmail(user.email, user.email_verified, ADMIN_ALLOWLIST);
  if (record.ownerUid !== user.uid && !isAdmin) {
    res.status(403).json({ error: 'You do not have permission to access this document.' });
    return;
  }

  let filePath: string;
  try {
    filePath = resolveSafeStoragePath(UPLOAD_DIR, record.storedName);
  } catch {
    res.status(400).json({ error: 'Invalid file reference.' });
    return;
  }

  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Stored file is unavailable.' });
    return;
  }

  const downloadMode = req.query.download === '1';
  const asciiName = record.displayName.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, '');
  res.setHeader('Content-Type', record.mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  res.setHeader(
    'Content-Disposition',
    `${downloadMode ? 'attachment' : 'inline'}; filename="${asciiName}"`
  );

  const stream = fs.createReadStream(filePath);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.status(500).json({ error: 'Unable to read stored file.' });
    }
  });
  stream.pipe(res);
});

async function startServer(): Promise<void> {
  const isProd = process.env.NODE_ENV === 'production';

  if (isProd) {
    app.use(express.static(DIST_DIR));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ClearPass ID server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
