const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { BlobServiceClient } = require('@azure/storage-blob');

let containerClient = null;
let supabaseConfig = null;
let storageMode = 'local-fs';

function getBlobRootDir() {
  const baseDir = process.env.DATA_DIR
    ? path.resolve(process.env.DATA_DIR)
    : path.join(__dirname, '..', 'data');
  return path.join(baseDir, 'blobs');
}

function getContainerName() {
  if (storageMode === 'supabase-storage') {
    return (process.env.SUPABASE_STORAGE_BUCKET || 'documents').trim();
  }
  return (process.env.AZURE_STORAGE_CONTAINER || 'documents').trim();
}

function getStorageDriverInfo() {
  if (storageMode === 'azure-blob') {
    return {
      driver: 'azure-blob',
      label: 'Azure Blob Storage',
      container: getContainerName(),
      cloud: true
    };
  }
  if (storageMode === 'supabase-storage') {
    return {
      driver: 'supabase-storage',
      label: 'Supabase Storage',
      container: getContainerName(),
      cloud: true
    };
  }
  return {
    driver: 'local-fs',
    label: 'Penyimpanan Lokal (Fallback)',
    container: getContainerName(),
    cloud: false
  };
}

/**
 * Resolve a blob key to a safe local filesystem path inside getBlobRootDir().
 */
function resolveSafeLocalPath(blobKey) {
  const root = path.resolve(getBlobRootDir());
  const normalizedKey = String(blobKey || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');
  if (!normalizedKey || normalizedKey.includes('..')) {
    throw new Error('Blob key tidak valid');
  }
  const target = path.resolve(root, normalizedKey);
  if (!target.startsWith(root + path.sep) && target !== root) {
    throw new Error('Blob key di luar direktori penyimpanan');
  }
  return target;
}

function encodeBlobPath(blobKey) {
  return String(blobKey || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

function supabaseHeaders(extra = {}) {
  return {
    apikey: supabaseConfig.key,
    Authorization: `Bearer ${supabaseConfig.key}`,
    ...extra
  };
}

async function initStorage() {
  const connStr = (process.env.AZURE_STORAGE_CONNECTION_STRING || '').trim();
  if (connStr) {
    storageMode = 'azure-blob';
    supabaseConfig = null;
    const serviceClient = BlobServiceClient.fromConnectionString(connStr);
    containerClient = serviceClient.getContainerClient(getContainerName());
    // Default createIfNotExists() creates a private container (no anonymous public access).
    await containerClient.createIfNotExists();
    return;
  }

  const supabaseUrl = (process.env.SUPABASE_URL || '')
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/rest\/v1$/i, '')
    .replace(/\/+$/, '');
  const supabaseKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (supabaseUrl && supabaseKey) {
    storageMode = 'supabase-storage';
    containerClient = null;
    const bucket = getContainerName();
    supabaseConfig = { url: supabaseUrl, key: supabaseKey, bucket };

    const res = await fetch(`${supabaseUrl}/storage/v1/bucket`, {
      method: 'POST',
      headers: supabaseHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ id: bucket, name: bucket, public: false })
    });
    if (!res.ok && res.status !== 409) {
      const bodyText = await res.text();
      const alreadyExists =
        res.status === 400 &&
        (bodyText.includes('already exists') || bodyText.includes('Duplicate'));
      if (!alreadyExists) {
        throw new Error(`Supabase bucket init gagal (${res.status}): ${bodyText}`);
      }
    }
    return;
  }

  storageMode = 'local-fs';
  containerClient = null;
  supabaseConfig = null;
  fs.mkdirSync(getBlobRootDir(), { recursive: true });
}

async function uploadBlob(blobKey, buffer, mimeType) {
  if (storageMode === 'azure-blob' && containerClient) {
    const blockBlob = containerClient.getBlockBlobClient(blobKey);
    await blockBlob.uploadData(buffer, {
      blobHTTPHeaders: { blobContentType: mimeType || 'application/octet-stream' }
    });
    return;
  }

  if (storageMode === 'supabase-storage' && supabaseConfig) {
    const objectPath = `${encodeURIComponent(supabaseConfig.bucket)}/${encodeBlobPath(blobKey)}`;
    const res = await fetch(`${supabaseConfig.url}/storage/v1/object/${objectPath}`, {
      method: 'POST',
      headers: supabaseHeaders({
        'Content-Type': mimeType || 'application/octet-stream',
        'x-upsert': 'true'
      }),
      body: buffer
    });
    if (!res.ok) {
      const bodyText = await res.text();
      throw new Error(`Supabase upload gagal (${res.status}): ${bodyText}`);
    }
    return;
  }

  const target = resolveSafeLocalPath(blobKey);
  await fsp.mkdir(path.dirname(target), { recursive: true });
  await fsp.writeFile(target, buffer);
}

async function downloadBlob(blobKey) {
  if (storageMode === 'azure-blob' && containerClient) {
    const blockBlob = containerClient.getBlockBlobClient(blobKey);
    return blockBlob.downloadToBuffer();
  }

  if (storageMode === 'supabase-storage' && supabaseConfig) {
    const objectPath = `${encodeURIComponent(supabaseConfig.bucket)}/${encodeBlobPath(blobKey)}`;
    const res = await fetch(`${supabaseConfig.url}/storage/v1/object/${objectPath}`, {
      headers: supabaseHeaders()
    });
    if (!res.ok) {
      const bodyText = await res.text();
      const notFound =
        res.status === 404 ||
        (res.status === 400 && (bodyText.includes('not found') || bodyText.includes('Object not found')));
      const err = new Error(
        notFound ? 'Objek tidak ditemukan di Supabase Storage.' : `Supabase download gagal (${res.status}): ${bodyText}`
      );
      if (notFound) {
        err.statusCode = 404;
      }
      throw err;
    }
    return Buffer.from(await res.arrayBuffer());
  }

  const target = resolveSafeLocalPath(blobKey);
  return fsp.readFile(target);
}

async function deleteBlob(blobKey) {
  if (storageMode === 'azure-blob' && containerClient) {
    const blockBlob = containerClient.getBlockBlobClient(blobKey);
    await blockBlob.deleteIfExists();
    return;
  }

  if (storageMode === 'supabase-storage' && supabaseConfig) {
    const res = await fetch(
      `${supabaseConfig.url}/storage/v1/object/${encodeURIComponent(supabaseConfig.bucket)}`,
      {
        method: 'DELETE',
        headers: supabaseHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ prefixes: [blobKey] })
      }
    );
    if (!res.ok && res.status !== 404) {
      const bodyText = await res.text();
      throw new Error(`Supabase delete gagal (${res.status}): ${bodyText}`);
    }
    return;
  }

  const target = resolveSafeLocalPath(blobKey);
  try {
    await fsp.unlink(target);
  } catch (err) {
    if (err.code !== 'ENOENT') {
      throw err;
    }
  }
}

module.exports = {
  initStorage,
  uploadBlob,
  downloadBlob,
  deleteBlob,
  getStorageDriverInfo
};
