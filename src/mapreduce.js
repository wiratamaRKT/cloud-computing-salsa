const path = require('node:path');

const TEXT_EXTENSIONS = new Set(['.txt', '.md', '.csv', '.json', '.log']);

const STOPWORDS = new Set([
  'dan', 'yang', 'untuk', 'dari', 'dengan', 'pada', 'dalam', 'adalah', 'atau',
  'ini', 'itu', 'oleh', 'sebagai', 'ke', 'di', 'jika', 'akan', 'bisa', 'dapat',
  'juga', 'tidak', 'sudah', 'belum', 'saat', 'agar', 'karena', 'serta', 'lebih',
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'are', 'was', 'were',
  'have', 'has', 'not', 'but', 'into', 'using', 'used', 'data', 'file'
]);

function isTextReadable(doc) {
  const ext = path.extname(doc.original_name || '').toLowerCase();
  if (TEXT_EXTENSIONS.has(ext)) {
    return true;
  }
  return typeof doc.mime_type === 'string' && doc.mime_type.startsWith('text/');
}

function tokenizeWords(text) {
  const matches = text.toLowerCase().match(/[a-z]{3,}/g) || [];
  return matches.filter((word) => !STOPWORDS.has(word));
}

function chunkArray(items, chunkSize) {
  const chunks = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    chunks.push(items.slice(i, i + chunkSize));
  }
  return chunks;
}

/**
 * Execute an explicit Map -> Shuffle -> Reduce pipeline across accessible documents.
 */
async function runDocumentMapReduce(documents, readBlobBuffer) {
  const totalStart = performance.now();

  // --- Phase 1: MAP (parallel simulated worker chunks) ---
  const mapStart = performance.now();
  const chunkSize = Math.max(1, Math.ceil(documents.length / 4));
  const shards = chunkArray(documents, chunkSize);

  const workerOutputs = await Promise.all(
    shards.map(async (shard) => {
      const wordPairs = [];
      const categoryPairs = [];
      const extensionPairs = [];
      let textDocs = 0;

      for (const doc of shard) {
        const ext = (path.extname(doc.original_name || '').toLowerCase() || '.bin');
        categoryPairs.push({ key: doc.category || 'Lainnya', value: { count: 1, bytes: Number(doc.size_bytes || 0) } });
        extensionPairs.push({ key: ext, value: { count: 1, bytes: Number(doc.size_bytes || 0) } });

        if (isTextReadable(doc)) {
          try {
            const buffer = await readBlobBuffer(doc.blob_key);
            const words = tokenizeWords(buffer.toString('utf8'));
            textDocs += 1;
            for (const word of words) {
              wordPairs.push({ key: word, value: 1 });
            }
          } catch {
            // Skip unreadable blob gracefully without failing whole batch.
          }
        }
      }

      return { wordPairs, categoryPairs, extensionPairs, textDocs };
    })
  );

  const allWordPairs = [];
  const allCategoryPairs = [];
  const allExtensionPairs = [];
  let textDocumentsProcessed = 0;

  for (const out of workerOutputs) {
    textDocumentsProcessed += out.textDocs;
    allWordPairs.push(...out.wordPairs);
    allCategoryPairs.push(...out.categoryPairs);
    allExtensionPairs.push(...out.extensionPairs);
  }
  const mapDurationMs = Number((performance.now() - mapStart).toFixed(2));

  // --- Phase 2: SHUFFLE & GROUP BY KEY ---
  const shuffleStart = performance.now();
  const wordBuckets = new Map();
  for (const pair of allWordPairs) {
    if (!wordBuckets.has(pair.key)) {
      wordBuckets.set(pair.key, []);
    }
    wordBuckets.get(pair.key).push(pair.value);
  }

  const categoryBuckets = new Map();
  for (const pair of allCategoryPairs) {
    if (!categoryBuckets.has(pair.key)) {
      categoryBuckets.set(pair.key, []);
    }
    categoryBuckets.get(pair.key).push(pair.value);
  }

  const extensionBuckets = new Map();
  for (const pair of allExtensionPairs) {
    if (!extensionBuckets.has(pair.key)) {
      extensionBuckets.set(pair.key, []);
    }
    extensionBuckets.get(pair.key).push(pair.value);
  }
  const shuffleDurationMs = Number((performance.now() - shuffleStart).toFixed(2));

  // --- Phase 3: REDUCE ---
  const reduceStart = performance.now();
  const wordCounts = [];
  let totalWordsIndexed = 0;
  for (const [term, counts] of wordBuckets.entries()) {
    const sum = counts.reduce((acc, val) => acc + val, 0);
    totalWordsIndexed += sum;
    wordCounts.push({ term, count: sum });
  }
  wordCounts.sort((a, b) => b.count - a.count || a.term.localeCompare(b.term));

  const topTerms = wordCounts.slice(0, 12).map((item) => ({
    term: item.term,
    count: item.count,
    share: totalWordsIndexed > 0 ? Number(((item.count / totalWordsIndexed) * 100).toFixed(1)) : 0
  }));

  const byCategory = [];
  for (const [category, items] of categoryBuckets.entries()) {
    const agg = items.reduce(
      (acc, cur) => ({ count: acc.count + cur.count, bytes: acc.bytes + cur.bytes }),
      { count: 0, bytes: 0 }
    );
    byCategory.push({ category, count: agg.count, bytes: agg.bytes });
  }
  byCategory.sort((a, b) => b.count - a.count || a.category.localeCompare(b.category));

  const byExtension = [];
  for (const [extension, items] of extensionBuckets.entries()) {
    const agg = items.reduce(
      (acc, cur) => ({ count: acc.count + cur.count, bytes: acc.bytes + cur.bytes }),
      { count: 0, bytes: 0 }
    );
    byExtension.push({ extension, count: agg.count, bytes: agg.bytes });
  }
  byExtension.sort((a, b) => b.bytes - a.bytes || b.count - a.count);

  const reduceDurationMs = Number((performance.now() - reduceStart).toFixed(2));
  const totalDurationMs = Number((performance.now() - totalStart).toFixed(2));

  return {
    pipeline: {
      map: {
        workers: shards.length,
        documentsProcessed: documents.length,
        textDocumentsProcessed,
        pairsEmitted: allWordPairs.length + allCategoryPairs.length + allExtensionPairs.length,
        durationMs: mapDurationMs
      },
      shuffle: {
        uniqueWordKeys: wordBuckets.size,
        uniqueCategoryKeys: categoryBuckets.size,
        uniqueExtensionKeys: extensionBuckets.size,
        durationMs: shuffleDurationMs
      },
      reduce: {
        topTermsCount: topTerms.length,
        totalWordsIndexed,
        durationMs: reduceDurationMs
      }
    },
    topTerms,
    byCategory,
    byExtension,
    totalDurationMs,
    ranAt: new Date().toISOString()
  };
}

module.exports = {
  runDocumentMapReduce
};
