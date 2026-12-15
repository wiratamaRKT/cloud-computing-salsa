const fs = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');

let mode = 'sqlite';
let sqliteDb = null;
let pgPool = null;

function getDataDir() {
  return process.env.DATA_DIR
    ? path.resolve(process.env.DATA_DIR)
    : path.join(__dirname, '..', 'data');
}

function getDriverInfo() {
  if (mode === 'postgresql') {
    return {
      driver: 'postgresql',
      label: 'PostgreSQL (Cloud SQL)',
      cloud: true
    };
  }
  return {
    driver: 'sqlite',
    label: 'SQLite (Lokal)',
    cloud: false
  };
}

/**
 * Translate SQLite '?' positional placeholders to PostgreSQL '$1, $2, ...'.
 */
function toPgSql(sql) {
  let index = 0;
  return sql.replace(/\?/g, () => `$${++index}`);
}

async function queryAll(sql, params = []) {
  if (mode === 'postgresql') {
    const res = await pgPool.query(toPgSql(sql), params);
    return res.rows;
  }
  return sqliteDb.prepare(sql).all(...params);
}

async function queryOne(sql, params = []) {
  const rows = await queryAll(sql, params);
  return rows[0] || null;
}

async function execute(sql, params = []) {
  if (mode === 'postgresql') {
    const res = await pgPool.query(toPgSql(sql), params);
    return { changes: res.rowCount || 0, lastId: res.rows?.[0]?.id ?? null };
  }
  const info = sqliteDb.prepare(sql).run(...params);
  return { changes: info.changes, lastId: Number(info.lastInsertRowid) };
}

async function initDb() {
  if (pgPool || sqliteDb) {
    return;
  }

  const databaseUrl = (process.env.DATABASE_URL || '').trim();
  if (databaseUrl) {
    mode = 'postgresql';
    const isLocalHost =
      databaseUrl.includes('localhost') || databaseUrl.includes('127.0.0.1');
    pgPool = new Pool({
      connectionString: databaseUrl,
      ssl: isLocalHost ? false : { rejectUnauthorized: false },
      max: 3,
      idleTimeoutMillis: 10000
    });

    await pgPool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
        created_at TEXT NOT NULL
      )
    `);

    await pgPool.query(`
      CREATE TABLE IF NOT EXISTS documents (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        category TEXT NOT NULL,
        original_name TEXT NOT NULL,
        blob_key TEXT UNIQUE NOT NULL,
        mime_type TEXT NOT NULL,
        size_bytes INTEGER NOT NULL,
        storage_driver TEXT NOT NULL,
        created_at TEXT NOT NULL
      )
    `);
    return;
  }

  mode = 'sqlite';
  const { DatabaseSync } = require('node:sqlite');
  const dataDir = getDataDir();
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, 'arsipcloud.db');
  sqliteDb = new DatabaseSync(dbPath);
  sqliteDb.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      original_name TEXT NOT NULL,
      blob_key TEXT UNIQUE NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      storage_driver TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
}

async function closeDb() {
  if (pgPool) {
    await pgPool.end();
    pgPool = null;
  }
  if (sqliteDb) {
    sqliteDb.close();
    sqliteDb = null;
  }
}

async function findUserByEmail(email) {
  return queryOne(
    'SELECT id, name, email, password_hash, role, created_at FROM users WHERE LOWER(email) = LOWER(?)',
    [email.trim()]
  );
}

async function findUserById(id) {
  return queryOne(
    'SELECT id, name, email, role, created_at FROM users WHERE id = ?',
    [Number(id)]
  );
}

async function listUsers() {
  return queryAll(`
    SELECT
      u.id,
      u.name,
      u.email,
      u.role,
      u.created_at,
      COUNT(d.id) AS document_count,
      COALESCE(SUM(d.size_bytes), 0) AS total_bytes
    FROM users u
    LEFT JOIN documents d ON d.user_id = u.id
    GROUP BY u.id, u.name, u.email, u.role, u.created_at
    ORDER BY u.id ASC
  `);
}

async function createUser({ name, email, passwordHash, role = 'user' }) {
  const createdAt = new Date().toISOString();
  const cleanEmail = email.trim().toLowerCase();
  if (mode === 'postgresql') {
    const row = await queryOne(
      `INSERT INTO users (name, email, password_hash, role, created_at)
       VALUES (?, ?, ?, ?, ?)
       RETURNING id, name, email, role, created_at`,
      [name.trim(), cleanEmail, passwordHash, role, createdAt]
    );
    return row;
  }
  const { lastId } = await execute(
    `INSERT INTO users (name, email, password_hash, role, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    [name.trim(), cleanEmail, passwordHash, role, createdAt]
  );
  return findUserById(lastId);
}

async function updateUserRole(id, role) {
  await execute('UPDATE users SET role = ? WHERE id = ?', [role, Number(id)]);
  return findUserById(id);
}

async function countUsers() {
  const row = await queryOne('SELECT COUNT(*) AS count FROM users');
  return Number(row?.count || 0);
}

async function createDocument(doc) {
  const createdAt = new Date().toISOString();
  if (mode === 'postgresql') {
    const inserted = await queryOne(
      `INSERT INTO documents (
        user_id, title, category, original_name, blob_key, mime_type, size_bytes, storage_driver, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      RETURNING id`,
      [
        doc.userId,
        doc.title,
        doc.category,
        doc.originalName,
        doc.blobKey,
        doc.mimeType,
        doc.sizeBytes,
        doc.storageDriver,
        createdAt
      ]
    );
    return getDocumentById(inserted.id);
  }
  const { lastId } = await execute(
    `INSERT INTO documents (
      user_id, title, category, original_name, blob_key, mime_type, size_bytes, storage_driver, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      doc.userId,
      doc.title,
      doc.category,
      doc.originalName,
      doc.blobKey,
      doc.mimeType,
      doc.sizeBytes,
      doc.storageDriver,
      createdAt
    ]
  );
  return getDocumentById(lastId);
}

async function listDocuments({ userId, isAdmin, category, search }) {
  const clauses = [];
  const params = [];

  if (!isAdmin) {
    clauses.push('d.user_id = ?');
    params.push(Number(userId));
  }
  if (category && category !== 'Semua') {
    clauses.push('d.category = ?');
    params.push(category);
  }
  if (search && search.trim()) {
    const term = `%${search.trim().toLowerCase()}%`;
    clauses.push('(LOWER(d.title) LIKE ? OR LOWER(d.original_name) LIKE ?)');
    params.push(term, term);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  return queryAll(
    `SELECT
      d.id,
      d.user_id,
      d.title,
      d.category,
      d.original_name,
      d.blob_key,
      d.mime_type,
      d.size_bytes,
      d.storage_driver,
      d.created_at,
      u.name AS owner_name,
      u.email AS owner_email
    FROM documents d
    JOIN users u ON u.id = d.user_id
    ${where}
    ORDER BY d.created_at DESC, d.id DESC`,
    params
  );
}

async function getDocumentById(id) {
  return queryOne(
    `SELECT
      d.id,
      d.user_id,
      d.title,
      d.category,
      d.original_name,
      d.blob_key,
      d.mime_type,
      d.size_bytes,
      d.storage_driver,
      d.created_at,
      u.name AS owner_name,
      u.email AS owner_email
    FROM documents d
    JOIN users u ON u.id = d.user_id
    WHERE d.id = ?`,
    [Number(id)]
  );
}

async function deleteDocument(id) {
  return execute('DELETE FROM documents WHERE id = ?', [Number(id)]);
}

async function countDocuments() {
  const row = await queryOne('SELECT COUNT(*) AS count FROM documents');
  return Number(row?.count || 0);
}

async function getStorageStats({ userId, isAdmin }) {
  const where = isAdmin ? '' : 'WHERE user_id = ?';
  const params = isAdmin ? [] : [Number(userId)];
  const row = await queryOne(
    `SELECT
      COUNT(*) AS total_documents,
      COALESCE(SUM(size_bytes), 0) AS total_bytes,
      COUNT(DISTINCT category) AS categories_count
    FROM documents
    ${where}`,
    params
  );
  return {
    totalDocuments: Number(row?.total_documents || 0),
    totalBytes: Number(row?.total_bytes || 0),
    categoriesCount: Number(row?.categories_count || 0)
  };
}

module.exports = {
  initDb,
  closeDb,
  getDriverInfo,
  findUserByEmail,
  findUserById,
  listUsers,
  createUser,
  updateUserRole,
  countUsers,
  createDocument,
  listDocuments,
  getDocumentById,
  deleteDocument,
  countDocuments,
  getStorageStats
};
