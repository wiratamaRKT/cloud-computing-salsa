require('dotenv').config();

const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const express = require('express');
const multer = require('multer');

const db = require('./db');
const storage = require('./storage');
const auth = require('./auth');
const { runDocumentMapReduce } = require('./mapreduce');

const ALLOWED_EXTENSIONS = new Set([
  '.pdf', '.txt', '.md', '.csv', '.json',
  '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
  '.png', '.jpg', '.jpeg', '.webp'
]);

const ALLOWED_CATEGORIES = new Set([
  'Akademik', 'Laporan', 'Teknis', 'Administrasi', 'Lainnya'
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      const err = new Error(`Format file ${ext || '(tanpa ekstensi)'} tidak diizinkan.`);
      err.status = 400;
      return cb(err);
    }
    cb(null, true);
  }
});

function sanitizeFilename(name) {
  const base = path.basename(String(name || 'dokumen.txt'));
  return base.replace(/[^a-zA-Z0-9._-]/g, '_');
}

function getClientRuntimeInfo() {
  const mem = process.memoryUsage();
  return {
    hostname: os.hostname(),
    nodeVersion: process.version,
    platform: `${os.platform()} ${os.arch()}`,
    cpuCount: os.cpus().length,
    memoryRssMb: Number((mem.rss / (1024 * 1024)).toFixed(1)),
    memoryHeapUsedMb: Number((mem.heapUsed / (1024 * 1024)).toFixed(1)),
    uptimeSec: Math.floor(process.uptime())
  };
}

async function seedInitialData() {
  const userCount = await db.countUsers();
  let adminUser = null;
  let regularUser = null;

  if (userCount === 0) {
    const adminHash = await auth.hashPassword('admin123');
    const userHash = await auth.hashPassword('user123');
    try {
      adminUser = await db.createUser({
        name: 'Admin Cloud',
        email: 'admin@arsipcloud.id',
        passwordHash: adminHash,
        role: 'admin'
      });
      regularUser = await db.createUser({
        name: 'Salsa Mahasiswi',
        email: 'salsa@arsipcloud.id',
        passwordHash: userHash,
        role: 'user'
      });
    } catch (err) {
      const isUnique =
        err.code === '23505' || String(err.message || '').includes('UNIQUE');
      if (!isUnique) {
        throw err;
      }
      adminUser = await db.findUserByEmail('admin@arsipcloud.id');
      regularUser = await db.findUserByEmail('salsa@arsipcloud.id');
    }
  } else {
    adminUser = await db.findUserByEmail('admin@arsipcloud.id');
    regularUser = await db.findUserByEmail('salsa@arsipcloud.id');
  }

  const docCount = await db.countDocuments();
  if (docCount === 0 && adminUser && regularUser) {
    const driver = storage.getStorageDriverInfo().driver;
    const samples = [
      {
        userId: adminUser.id,
        title: 'Catatan Arsitektur Cloud & Container',
        category: 'Teknis',
        originalName: 'catatan-arsitektur-cloud.md',
        mimeType: 'text/markdown',
        content: [
          '# Arsitektur Cloud ArsipCloud',
          '',
          'Layanan aplikasi berjalan di dalam container Docker pada platform cloud.',
          'Seluruh komponen dikelola terpusat untuk memudahkan resource management.',
          'Dokumen disimpan pada Cloud Object Storage (Azure Blob / Supabase Storage) dengan akses private.',
          'Autentikasi memakai JWT HttpOnly dan otorisasi berbasis peran admin serta user.'
        ].join('\n')
      },
      {
        userId: regularUser.id,
        title: 'Laporan Praktikum Virtualisasi Docker',
        category: 'Akademik',
        originalName: 'laporan-praktikum-docker.txt',
        mimeType: 'text/plain',
        content: [
          'Praktikum Virtualisasi dan Container Cloud Computing.',
          'Container Docker membungkus runtime Node.js bersama modul penyimpanan Cloud Storage.',
          'Keamanan cloud dijaga lewat environment variable secret, HTTPS, dan kontrol akses RBAC.',
          'Analitik MapReduce memproses dokumen teks melalui fase Map, Shuffle, dan Reduce.'
        ].join('\n')
      },
      {
        userId: regularUser.id,
        title: 'Rekap Inventaris Modul Cloud Lab',
        category: 'Laporan',
        originalName: 'rekap-inventaris-lab.csv',
        mimeType: 'text/csv',
        content: [
          'komponen,layanan_cloud,status,catatan',
          'virtualization,Docker Container (Render / Azure),aktif,container docker port 3000',
          'cloud_storage,Supabase Storage / Azure Blob,aktif,private bucket documents',
          'database,PostgreSQL Cloud,aktif,fallback sqlite lokal',
          'security,RBAC JWT HTTPS,aktif,autentikasi peran admin dan user',
          'resource_management,Cloud Metrics & Environment,aktif,monitoring cpu memori metrik'
        ].join('\n')
      }
    ];

    for (const sample of samples) {
      const buffer = Buffer.from(sample.content, 'utf8');
      const blobKey = `${sample.userId}/seed-${crypto.randomBytes(4).toString('hex')}-${sample.originalName}`;
      await storage.uploadBlob(blobKey, buffer, sample.mimeType);
      await db.createDocument({
        userId: sample.userId,
        title: sample.title,
        category: sample.category,
        originalName: sample.originalName,
        blobKey,
        mimeType: sample.mimeType,
        sizeBytes: buffer.length,
        storageDriver: driver
      });
    }
  }
}

async function initApp() {
  await db.initDb();
  await storage.initStorage();
  await seedInitialData();
}

let sharedInitPromise = null;

function ensureInitialized() {
  if (!sharedInitPromise) {
    sharedInitPromise = initApp().catch((err) => {
      sharedInitPromise = null;
      throw err;
    });
  }
  return sharedInitPromise;
}

function createApp(options = {}) {
  const app = express();
  app.disable('x-powered-by');

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  app.use(express.json({ limit: '1mb' }));

  if (options.autoInit) {
    app.use('/api', async (_req, _res, next) => {
      try {
        await ensureInitialized();
        next();
      } catch (err) {
        next(err);
      }
    });
  }

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      uptimeSec: Math.floor(process.uptime()),
      storage: storage.getStorageDriverInfo(),
      database: db.getDriverInfo(),
      timestamp: new Date().toISOString()
    });
  });

  app.post('/api/auth/register', async (req, res, next) => {
    try {
      const { name, email, password } = req.body || {};
      if (!name || typeof name !== 'string' || name.trim().length < 2) {
        return res.status(400).json({ error: 'Nama minimal 2 karakter.' });
      }
      if (!email || typeof email !== 'string' || !email.includes('@')) {
        return res.status(400).json({ error: 'Alamat email tidak valid.' });
      }
      if (!password || typeof password !== 'string' || password.length < 6) {
        return res.status(400).json({ error: 'Kata sandi minimal 6 karakter.' });
      }

      const existing = await db.findUserByEmail(email);
      if (existing) {
        return res.status(409).json({ error: 'Email sudah terdaftar.' });
      }

      const passwordHash = await auth.hashPassword(password);
      // Registration always creates standard 'user' role to enforce least privilege.
      const user = await db.createUser({
        name,
        email,
        passwordHash,
        role: 'user'
      });

      const token = auth.signAuthToken(user);
      auth.setAuthCookie(res, token);
      res.status(201).json({ user });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/login', async (req, res, next) => {
    try {
      const { email, password } = req.body || {};
      if (!email || !password) {
        return res.status(400).json({ error: 'Email dan kata sandi wajib diisi.' });
      }

      const userRecord = await db.findUserByEmail(String(email));
      if (!userRecord) {
        return res.status(401).json({ error: 'Email atau kata sandi salah.' });
      }

      const ok = await auth.verifyPassword(String(password), userRecord.password_hash);
      if (!ok) {
        return res.status(401).json({ error: 'Email atau kata sandi salah.' });
      }

      const user = {
        id: userRecord.id,
        name: userRecord.name,
        email: userRecord.email,
        role: userRecord.role,
        created_at: userRecord.created_at
      };
      const token = auth.signAuthToken(user);
      auth.setAuthCookie(res, token);
      res.json({ user });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/logout', (_req, res) => {
    auth.clearAuthCookie(res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', auth.requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  app.get('/api/documents', auth.requireAuth, async (req, res, next) => {
    try {
      const isAdmin = req.user.role === 'admin';
      const category = typeof req.query.category === 'string' ? req.query.category : '';
      const search = typeof req.query.q === 'string' ? req.query.q : '';

      const [documents, stats] = await Promise.all([
        db.listDocuments({ userId: req.user.id, isAdmin, category, search }),
        db.getStorageStats({ userId: req.user.id, isAdmin })
      ]);

      res.json({
        documents,
        stats,
        storage: storage.getStorageDriverInfo()
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/documents', auth.requireAuth, upload.single('file'), async (req, res, next) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'Pilih file dokumen terlebih dahulu.' });
      }

      const safeName = sanitizeFilename(req.file.originalname);
      const rawTitle = (req.body?.title || '').trim();
      const title = rawTitle || path.parse(safeName).name;
      const rawCategory = (req.body?.category || 'Lainnya').trim();
      const category = ALLOWED_CATEGORIES.has(rawCategory) ? rawCategory : 'Lainnya';

      const uniqueSuffix = crypto.randomBytes(4).toString('hex');
      const blobKey = `${req.user.id}/${Date.now()}-${uniqueSuffix}-${safeName}`;
      const mimeType = req.file.mimetype || 'application/octet-stream';

      await storage.uploadBlob(blobKey, req.file.buffer, mimeType);

      const doc = await db.createDocument({
        userId: req.user.id,
        title,
        category,
        originalName: safeName,
        blobKey,
        mimeType,
        sizeBytes: req.file.size,
        storageDriver: storage.getStorageDriverInfo().driver
      });

      res.status(201).json({ document: doc });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/documents/:id/download', auth.requireAuth, async (req, res, next) => {
    try {
      const doc = await db.getDocumentById(req.params.id);
      if (!doc) {
        return res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
      }
      if (doc.user_id !== req.user.id && req.user.role !== 'admin') {
        return res.status(403).json({ error: 'Anda tidak memiliki hak akses ke dokumen ini.' });
      }

      const buffer = await storage.downloadBlob(doc.blob_key);
      const safeDownloadName = sanitizeFilename(doc.original_name);
      res.setHeader('Content-Type', doc.mime_type || 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${safeDownloadName}"`);
      res.setHeader('Content-Length', buffer.length);
      res.send(buffer);
    } catch (err) {
      if (err.code === 'ENOENT' || err.statusCode === 404) {
        return res.status(404).json({ error: 'File blob tidak ditemukan di penyimpanan.' });
      }
      next(err);
    }
  });

  app.delete('/api/documents/:id', auth.requireAuth, async (req, res, next) => {
    try {
      const doc = await db.getDocumentById(req.params.id);
      if (!doc) {
        return res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
      }
      if (doc.user_id !== req.user.id && req.user.role !== 'admin') {
        return res.status(403).json({ error: 'Anda tidak memiliki hak menghapus dokumen ini.' });
      }

      await storage.deleteBlob(doc.blob_key);
      await db.deleteDocument(doc.id);
      res.json({ ok: true, id: doc.id });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/analytics/mapreduce', auth.requireAuth, async (req, res, next) => {
    try {
      const isAdmin = req.user.role === 'admin';
      const documents = await db.listDocuments({
        userId: req.user.id,
        isAdmin,
        category: '',
        search: ''
      });
      const result = await runDocumentMapReduce(documents, (key) => storage.downloadBlob(key));
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/admin/users', auth.requireAuth, auth.requireAdmin, async (_req, res, next) => {
    try {
      const users = await db.listUsers();
      res.json({ users });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/admin/users/:id/role', auth.requireAuth, auth.requireAdmin, async (req, res, next) => {
    try {
      const targetId = Number(req.params.id);
      const { role } = req.body || {};
      if (!['admin', 'user'].includes(role)) {
        return res.status(400).json({ error: 'Peran harus admin atau user.' });
      }
      if (targetId === req.user.id && role !== 'admin') {
        return res.status(400).json({ error: 'Admin tidak dapat menurunkan perannya sendiri.' });
      }
      const existing = await db.findUserById(targetId);
      if (!existing) {
        return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      }
      const updated = await db.updateUserRole(targetId, role);
      res.json({ user: updated });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/system/resources', auth.requireAuth, async (req, res, next) => {
    try {
      const isAdmin = req.user.role === 'admin';
      const totals = await db.getStorageStats({ userId: req.user.id, isAdmin });
      const storageInfo = storage.getStorageDriverInfo();
      const dbInfo = db.getDriverInfo();

      const isVercel = Boolean(process.env.VERCEL);
      const isRender = Boolean(process.env.RENDER || process.env.RENDER_SERVICE_NAME);
      const isAzure = Boolean(process.env.AZURE_STORAGE_CONNECTION_STRING || process.env.CONTAINER_APP_NAME);

      res.json({
        storage: storageInfo,
        database: dbInfo,
        cloud: {
          provider: isVercel
            ? 'Vercel (Cloud Platform)'
            : (isRender ? 'Render (Docker)' : (isAzure ? 'Microsoft Azure' : 'Lokal (Docker / Node.js)')),
          resourceGroup: process.env.AZURE_RESOURCE_GROUP || (isVercel ? 'vercel-serverless' : (isRender ? 'render-web-service' : 'rg-arsipcloud')),
          region: process.env.VERCEL_REGION || process.env.CLOUD_REGION || process.env.AZURE_REGION || (isRender ? 'singapore' : 'local'),
          containerAppName: process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.RENDER_SERVICE_NAME || process.env.CONTAINER_APP_NAME || 'arsipcloud-app',
          revision: (process.env.VERCEL_GIT_COMMIT_SHA || process.env.RENDER_GIT_COMMIT || '').slice(0, 7) || process.env.CONTAINER_APP_REVISION || 'local-dev'
        },
        runtime: getClientRuntimeInfo(),
        security: {
          authMethod: 'JWT HttpOnly Cookie + bcrypt',
          rbacEnabled: true,
          privateBlobAccess: true,
          httpsEnforced: process.env.NODE_ENV === 'production'
        },
        totals
      });
    } catch (err) {
      next(err);
    }
  });

  const publicDir = path.join(__dirname, '..', 'public');
  app.use(express.static(publicDir));

  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      return next();
    }
    res.sendFile(path.join(publicDir, 'index.html'));
  });

  app.use((err, _req, res, _next) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'Ukuran file melebihi batas maksimal 10 MB.' });
      }
      return res.status(400).json({ error: err.message });
    }
    const status = err.status || 500;
    if (status >= 500) {
      console.error('[server]', err);
    }
    res.status(status).json({ error: err.message || 'Terjadi kesalahan pada server.' });
  });

  return app;
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  initApp()
    .then(() => {
      const app = createApp();
      app.listen(port, '0.0.0.0', () => {
        console.log(
          `[arsipcloud] berjalan di http://localhost:${port} | storage=${storage.getStorageDriverInfo().driver} | db=${db.getDriverInfo().driver}`
        );
      });
    })
    .catch((err) => {
      console.error('[arsipcloud] gagal inisialisasi:', err);
      process.exit(1);
    });
}

const defaultApp = createApp({ autoInit: true });
defaultApp.createApp = createApp;
defaultApp.initApp = initApp;

module.exports = defaultApp;
