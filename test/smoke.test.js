const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'arsipcloud-test-'));
process.env.DATA_DIR = tempDataDir;
process.env.JWT_SECRET = 'test-secret-key-for-smoke';
process.env.NODE_ENV = 'test';

const db = require('../src/db');
const storage = require('../src/storage');
const { createApp, initApp } = require('../src/server');

let server;
let baseUrl;

function extractCookie(setCookieHeader) {
  if (!setCookieHeader) return '';
  const first = Array.isArray(setCookieHeader) ? setCookieHeader[0] : setCookieHeader;
  return first.split(';')[0];
}

test.before(async () => {
  await initApp();
  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await db.closeDb();
  fs.rmSync(tempDataDir, { recursive: true, force: true });
});

test('GET /api/health returns 200 and active driver metadata', async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, 'ok');
  assert.equal(body.storage.driver, 'local-fs');
  assert.equal(body.database.driver, 'sqlite');
});

test('Static frontend files serve with 200 OK and pass unslop checks', async () => {
  for (const asset of ['/', '/styles.css', '/app.js']) {
    const res = await fetch(`${baseUrl}${asset}`);
    assert.equal(res.status, 200);
  }
  const html = await (await fetch(`${baseUrl}/`)).text();
  const css = await (await fetch(`${baseUrl}/styles.css`)).text();
  assert.equal(/[\u{1F300}-\u{1FAFF}]/u.test(html), false, 'HTML must not contain emoji');
  assert.equal(css.includes('transition: all'), false, 'CSS must not use transition: all');
  assert.equal(css.includes('text-transform: uppercase'), false, 'CSS must not use uppercase labels');
});

test('Unauthenticated GET /api/documents returns 401', async () => {
  const res = await fetch(`${baseUrl}/api/documents`);
  assert.equal(res.status, 401);
});

test('User RBAC blocks admin endpoints and restricts documents to own files', async () => {
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'salsa@arsipcloud.id', password: 'user123' })
  });
  assert.equal(loginRes.status, 200);
  const userCookie = extractCookie(loginRes.headers.get('set-cookie'));
  assert.ok(userCookie.startsWith('arsip_token='));

  const adminUsersRes = await fetch(`${baseUrl}/api/admin/users`, {
    headers: { Cookie: userCookie }
  });
  assert.equal(adminUsersRes.status, 403);

  const docsRes = await fetch(`${baseUrl}/api/documents`, {
    headers: { Cookie: userCookie }
  });
  assert.equal(docsRes.status, 200);
  const docsBody = await docsRes.json();
  assert.equal(docsBody.documents.length, 2);
  assert.ok(docsBody.documents.every((d) => d.owner_email === 'salsa@arsipcloud.id'));
});

test('Register, upload, download, MapReduce, RBAC isolation, and delete flow', async () => {
  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Budi Penguji',
      email: 'budi@arsipcloud.id',
      password: 'password123'
    })
  });
  assert.equal(regRes.status, 201);
  const regBody = await regRes.json();
  assert.equal(regBody.user.role, 'user');
  const budiCookie = extractCookie(regRes.headers.get('set-cookie'));

  // Regular user cannot download seeded admin/salsa document id 1
  const forbiddenDownload = await fetch(`${baseUrl}/api/documents/1/download`, {
    headers: { Cookie: budiCookie }
  });
  assert.equal(forbiddenDownload.status, 403);

  // Upload a text document
  const form = new FormData();
  const sampleText = 'azure container docker cloud azure storage cloud mapreduce';
  form.append('title', 'Uji Cloud Storage');
  form.append('category', 'Teknis');
  form.append('file', new Blob([sampleText], { type: 'text/plain' }), 'uji-cloud.txt');

  const uploadRes = await fetch(`${baseUrl}/api/documents`, {
    method: 'POST',
    headers: { Cookie: budiCookie },
    body: form
  });
  assert.equal(uploadRes.status, 201);
  const { document: createdDoc } = await uploadRes.json();
  assert.equal(createdDoc.title, 'Uji Cloud Storage');

  // List documents shows uploaded doc
  const listRes = await fetch(`${baseUrl}/api/documents`, {
    headers: { Cookie: budiCookie }
  });
  const listBody = await listRes.json();
  assert.equal(listBody.documents.length, 1);
  assert.equal(listBody.documents[0].id, createdDoc.id);

  // Download returns exact uploaded bytes
  const dlRes = await fetch(`${baseUrl}/api/documents/${createdDoc.id}/download`, {
    headers: { Cookie: budiCookie }
  });
  assert.equal(dlRes.status, 200);
  const downloadedText = await dlRes.text();
  assert.equal(downloadedText, sampleText);

  // Run MapReduce and verify extracted terms
  const mrRes = await fetch(`${baseUrl}/api/analytics/mapreduce`, {
    method: 'POST',
    headers: { Cookie: budiCookie }
  });
  assert.equal(mrRes.status, 200);
  const mrBody = await mrRes.json();
  assert.equal(mrBody.pipeline.map.documentsProcessed, 1);
  assert.equal(mrBody.pipeline.map.textDocumentsProcessed, 1);
  const azureTerm = mrBody.topTerms.find((t) => t.term === 'azure');
  const cloudTerm = mrBody.topTerms.find((t) => t.term === 'cloud');
  assert.equal(azureTerm.count, 2);
  assert.equal(cloudTerm.count, 2);

  // Delete document and verify 404 afterward
  const delRes = await fetch(`${baseUrl}/api/documents/${createdDoc.id}`, {
    method: 'DELETE',
    headers: { Cookie: budiCookie }
  });
  assert.equal(delRes.status, 200);

  const afterDelRes = await fetch(`${baseUrl}/api/documents/${createdDoc.id}/download`, {
    headers: { Cookie: budiCookie }
  });
  assert.equal(afterDelRes.status, 404);
});

test('Admin can list all users, view all documents, and inspect system resources', async () => {
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@arsipcloud.id', password: 'admin123' })
  });
  assert.equal(loginRes.status, 200);
  const adminCookie = extractCookie(loginRes.headers.get('set-cookie'));

  const usersRes = await fetch(`${baseUrl}/api/admin/users`, {
    headers: { Cookie: adminCookie }
  });
  assert.equal(usersRes.status, 200);
  const usersBody = await usersRes.json();
  assert.ok(usersBody.users.length >= 2);
  assert.equal('password_hash' in usersBody.users[0], false);

  const docsRes = await fetch(`${baseUrl}/api/documents`, {
    headers: { Cookie: adminCookie }
  });
  assert.equal(docsRes.status, 200);
  const docsBody = await docsRes.json();
  assert.equal(docsBody.documents.length, 3);

  const sysRes = await fetch(`${baseUrl}/api/system/resources`, {
    headers: { Cookie: adminCookie }
  });
  assert.equal(sysRes.status, 200);
  const sysBody = await sysRes.json();
  assert.equal(sysBody.cloud.provider, 'Lokal (Docker / Node.js)');
  assert.equal(sysBody.cloud.serviceName, 'arsipcloud-app');
  assert.equal(sysBody.security.rbacEnabled, true);
  assert.ok(sysBody.runtime.cpuCount >= 1);
});

test('Supabase Storage driver initializes bucket, uploads, downloads, and deletes objects', async () => {
  const objects = new Map();
  let bucketCreated = false;

  const mockSupabase = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      const body = Buffer.concat(chunks);
      assert.equal(req.headers.apikey, 'mock-service-key');
      assert.equal(req.headers.authorization, 'Bearer mock-service-key');

      if (req.method === 'POST' && req.url === '/storage/v1/bucket') {
        const payload = JSON.parse(body.toString('utf8'));
        assert.equal(payload.id, 'docs-bucket');
        assert.equal(payload.public, false);
        bucketCreated = true;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ name: 'docs-bucket' }));
      }

      if (req.method === 'POST' && req.url.startsWith('/storage/v1/object/docs-bucket/')) {
        const key = decodeURIComponent(req.url.slice('/storage/v1/object/docs-bucket/'.length));
        objects.set(key, body);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ Key: key }));
      }

      if (req.method === 'GET' && req.url.startsWith('/storage/v1/object/docs-bucket/')) {
        const key = decodeURIComponent(req.url.slice('/storage/v1/object/docs-bucket/'.length));
        if (!objects.has(key)) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ error: 'Object not found' }));
        }
        res.writeHead(200, { 'Content-Type': 'text/plain' });
        return res.end(objects.get(key));
      }

      if (req.method === 'DELETE' && req.url === '/storage/v1/object/docs-bucket') {
        const payload = JSON.parse(body.toString('utf8'));
        for (const prefix of payload.prefixes || []) {
          objects.delete(prefix);
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify([]));
      }

      res.writeHead(404);
      res.end('Not found');
    });
  });

  await new Promise((resolve) => mockSupabase.listen(0, '127.0.0.1', resolve));
  const addr = mockSupabase.address();

  const prevUrl = process.env.SUPABASE_URL;
  const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const prevBucket = process.env.SUPABASE_STORAGE_BUCKET;

  try {
    process.env.SUPABASE_URL = `http://127.0.0.1:${addr.port}`;
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'mock-service-key';
    process.env.SUPABASE_STORAGE_BUCKET = 'docs-bucket';

    await storage.initStorage();
    assert.equal(bucketCreated, true);
    assert.deepEqual(storage.getStorageDriverInfo(), {
      driver: 'supabase-storage',
      label: 'Supabase Storage',
      container: 'docs-bucket',
      cloud: true
    });

    const samplePayload = Buffer.from('uji-supabase-storage', 'utf8');
    await storage.uploadBlob('2/uji file.txt', samplePayload, 'text/plain');
    const downloaded = await storage.downloadBlob('2/uji file.txt');
    assert.equal(downloaded.toString('utf8'), 'uji-supabase-storage');

    await storage.deleteBlob('2/uji file.txt');
    await assert.rejects(() => storage.downloadBlob('2/uji file.txt'), (err) => err.statusCode === 404);
  } finally {
    if (prevUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevUrl;
    if (prevKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
    if (prevBucket === undefined) delete process.env.SUPABASE_STORAGE_BUCKET;
    else process.env.SUPABASE_STORAGE_BUCKET = prevBucket;

    await storage.initStorage();
    await new Promise((resolve) => mockSupabase.close(resolve));
  }
});

test('Vercel serverless handler serves GET /api/health with 200 OK', async () => {
  const handler = require('../api/index');
  const vercelServer = http.createServer(handler);
  await new Promise((resolve) => vercelServer.listen(0, '127.0.0.1', resolve));
  const addr = vercelServer.address();
  try {
    const res = await fetch(`http://127.0.0.1:${addr.port}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'ok');
  } finally {
    await new Promise((resolve) => vercelServer.close(resolve));
  }
});
