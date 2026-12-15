const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { BlobServiceClient } = require('@azure/storage-blob');

let containerClient = null;
let storageMode = 'local-fs';

function getBlobRootDir() {
  const baseDir = process.env.DATA_DIR
    ? path.resolve(process.env.DATA_DIR)
    : path.join(__dirname, '..', 'data');
  return path.join(baseDir, 'blobs');
}

function getContainerName() {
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

async function initStorage() {
  const connStr = (process.env.AZURE_STORAGE_CONNECTION_STRING || '').trim();
  if (connStr) {
    storageMode = 'azure-blob';
    const serviceClient = BlobServiceClient.fromConnectionString(connStr);
    containerClient = serviceClient.getContainerClient(getContainerName());
    // Default createIfNotExists() creates a private container (no anonymous public access).
    await containerClient.createIfNotExists();
    return;
  }

  storageMode = 'local-fs';
  containerClient = null;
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

  const target = resolveSafeLocalPath(blobKey);
  await fsp.mkdir(path.dirname(target), { recursive: true });
  await fsp.writeFile(target, buffer);
}

async function downloadBlob(blobKey) {
  if (storageMode === 'azure-blob' && containerClient) {
    const blockBlob = containerClient.getBlockBlobClient(blobKey);
    return blockBlob.downloadToBuffer();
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
