const state = {
  user: null,
  authMode: 'login',
  activeView: 'documents',
  selectedCategory: 'Semua',
  searchQuery: '',
  documents: [],
  storageInfo: null
};

const els = {
  authScreen: document.getElementById('auth-screen'),
  appShell: document.getElementById('app-shell'),
  authForm: document.getElementById('auth-form'),
  authTabs: document.querySelectorAll('[data-auth-mode]'),
  registerNameGroup: document.getElementById('register-name-group'),
  authName: document.getElementById('auth-name'),
  authEmail: document.getElementById('auth-email'),
  authPassword: document.getElementById('auth-password'),
  authError: document.getElementById('auth-error'),
  authSubmit: document.getElementById('auth-submit'),
  sidebar: document.getElementById('sidebar'),
  sidebarBackdrop: document.getElementById('sidebar-backdrop'),
  mobileMenuBtn: document.getElementById('mobile-menu-btn'),
  navButtons: document.querySelectorAll('[data-view]'),
  navAdminBtn: document.getElementById('nav-admin-btn'),
  sidebarUserName: document.getElementById('sidebar-user-name'),
  sidebarUserEmail: document.getElementById('sidebar-user-email'),
  sidebarUserRole: document.getElementById('sidebar-user-role'),
  logoutBtn: document.getElementById('logout-btn'),
  cloudStatusDot: document.getElementById('cloud-status-dot'),
  cloudStatusLabel: document.getElementById('cloud-status-label'),
  views: {
    documents: document.getElementById('view-documents'),
    analytics: document.getElementById('view-analytics'),
    users: document.getElementById('view-users'),
    resources: document.getElementById('view-resources')
  },
  documentsScopeNote: document.getElementById('documents-scope-note'),
  toggleUploadBtn: document.getElementById('toggle-upload-btn'),
  closeUploadBtn: document.getElementById('close-upload-btn'),
  uploadPanel: document.getElementById('upload-panel'),
  uploadForm: document.getElementById('upload-form'),
  docTitle: document.getElementById('doc-title'),
  docCategory: document.getElementById('doc-category'),
  docFile: document.getElementById('doc-file'),
  uploadError: document.getElementById('upload-error'),
  uploadSubmitBtn: document.getElementById('upload-submit-btn'),
  statDocCount: document.getElementById('stat-doc-count'),
  statDocNote: document.getElementById('stat-doc-note'),
  statTotalBytes: document.getElementById('stat-total-bytes'),
  statCategoriesNote: document.getElementById('stat-categories-note'),
  statStorageDriver: document.getElementById('stat-storage-driver'),
  statStorageContainer: document.getElementById('stat-storage-container'),
  searchInput: document.getElementById('search-input'),
  categoryFilters: document.querySelectorAll('#category-filters .filter-pill'),
  documentsTbody: document.getElementById('documents-tbody'),
  runMapreduceBtn: document.getElementById('run-mapreduce-btn'),
  mrMapMs: document.getElementById('mr-map-ms'),
  mrMapPairs: document.getElementById('mr-map-pairs'),
  mrMapMeta: document.getElementById('mr-map-meta'),
  mrShuffleMs: document.getElementById('mr-shuffle-ms'),
  mrShuffleKeys: document.getElementById('mr-shuffle-keys'),
  mrShuffleMeta: document.getElementById('mr-shuffle-meta'),
  mrReduceMs: document.getElementById('mr-reduce-ms'),
  mrReduceWords: document.getElementById('mr-reduce-words'),
  mrReduceMeta: document.getElementById('mr-reduce-meta'),
  mrTotalDuration: document.getElementById('mr-total-duration'),
  mrTermsChart: document.getElementById('mr-terms-chart'),
  mrBreakdown: document.getElementById('mr-breakdown'),
  usersTbody: document.getElementById('users-tbody'),
  refreshResourcesBtn: document.getElementById('refresh-resources-btn'),
  resMemoryRss: document.getElementById('res-memory-rss'),
  resMemoryHeap: document.getElementById('res-memory-heap'),
  resUptime: document.getElementById('res-uptime'),
  resNodeVersion: document.getElementById('res-node-version'),
  resCpuCount: document.getElementById('res-cpu-count'),
  resPlatform: document.getElementById('res-platform'),
  resourceKvList: document.getElementById('resource-kv-list'),
  flowComputeLabel: document.getElementById('flow-compute-label'),
  flowStorageLabel: document.getElementById('flow-storage-label'),
  flowDbLabel: document.getElementById('flow-db-label'),
  toast: document.getElementById('toast')
};

let toastTimer = null;
let searchDebounce = null;

function showToast(message) {
  els.toast.textContent = message.replace(/\.+$/, '');
  els.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.classList.add('hidden');
  }, 2600);
}

function formatBytes(bytes) {
  const value = Number(bytes || 0);
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(iso) {
  if (!iso) return '-';
  return new Date(iso).toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    credentials: 'same-origin',
    ...options
  });
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;
  if (!res.ok) {
    const err = new Error(data?.error || `Permintaan gagal (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

function setAuthMode(mode) {
  state.authMode = mode;
  els.authTabs.forEach((tab) => {
    const active = tab.dataset.authMode === mode;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', String(active));
  });
  const isRegister = mode === 'register';
  els.registerNameGroup.classList.toggle('hidden', !isRegister);
  els.authSubmit.textContent = isRegister ? 'Daftar dan masuk' : 'Masuk ke ruang kerja';
  els.authPassword.setAttribute('autocomplete', isRegister ? 'new-password' : 'current-password');
  els.authError.classList.add('hidden');
}

function showAuthScreen() {
  state.user = null;
  els.appShell.classList.add('hidden');
  els.authScreen.classList.remove('hidden');
}

function showAppShell(user) {
  state.user = user;
  els.authScreen.classList.add('hidden');
  els.appShell.classList.remove('hidden');

  els.sidebarUserName.textContent = user.name;
  els.sidebarUserEmail.textContent = user.email;
  els.sidebarUserRole.textContent = user.role;
  els.sidebarUserRole.classList.toggle('is-admin', user.role === 'admin');

  const isAdmin = user.role === 'admin';
  els.navAdminBtn.classList.toggle('hidden', !isAdmin);
  els.documentsScopeNote.textContent = isAdmin
    ? 'Menampilkan seluruh dokumen milik semua pengguna'
    : 'Menampilkan dokumen pribadi milik akun Anda';

  if (!isAdmin && state.activeView === 'users') {
    switchView('documents');
  } else {
    switchView(state.activeView);
  }
}

function closeMobileSidebar() {
  els.sidebar.classList.remove('is-open');
  els.sidebarBackdrop.classList.add('hidden');
}

function switchView(viewName) {
  state.activeView = viewName;
  els.navButtons.forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.view === viewName);
  });
  Object.entries(els.views).forEach(([key, section]) => {
    section.classList.toggle('hidden', key !== viewName);
  });
  closeMobileSidebar();

  if (viewName === 'documents') {
    loadDocuments();
  } else if (viewName === 'analytics') {
    runMapReduce();
  } else if (viewName === 'users') {
    loadUsers();
  } else if (viewName === 'resources') {
    loadResources();
  }
}

function updateCloudFooter(storageInfo, dbInfo) {
  if (!storageInfo) return;
  const isCloud = Boolean(storageInfo.cloud);
  els.cloudStatusDot.classList.toggle('is-cloud', isCloud);
  els.cloudStatusDot.classList.toggle('is-local', !isCloud);
  const dbDriver = dbInfo?.driver || 'sqlite';
  els.cloudStatusLabel.textContent = `${storageInfo.driver} · ${dbDriver}`;
}

async function loadHealthBadge() {
  try {
    const health = await apiFetch('/api/health');
    updateCloudFooter(health.storage, health.database);
  } catch {
    // Keep default fallback label if health fetch fails transiently.
  }
}

async function loadDocuments() {
  try {
    const params = new URLSearchParams();
    if (state.selectedCategory && state.selectedCategory !== 'Semua') {
      params.set('category', state.selectedCategory);
    }
    if (state.searchQuery.trim()) {
      params.set('q', state.searchQuery.trim());
    }
    const query = params.toString();
    const data = await apiFetch(`/api/documents${query ? `?${query}` : ''}`);

    state.documents = data.documents;
    state.storageInfo = data.storage;

    els.statDocCount.textContent = String(data.stats.totalDocuments);
    els.statDocNote.textContent = state.user?.role === 'admin' ? 'Seluruh akun terdaftar' : 'Milik akun aktif';
    els.statTotalBytes.textContent = formatBytes(data.stats.totalBytes);
    els.statCategoriesNote.textContent = `${data.stats.categoriesCount} kategori aktif`;
    els.statStorageDriver.textContent = data.storage.driver;
    els.statStorageContainer.textContent = `container: ${data.storage.container}`;

    renderDocumentsTable(data.documents);
  } catch (err) {
    if (err.status === 401) {
      showAuthScreen();
      return;
    }
    showToast(err.message);
  }
}

function renderDocumentsTable(docs) {
  if (!docs || docs.length === 0) {
    els.documentsTbody.innerHTML =
      '<tr><td colspan="6" class="empty-cell">Belum ada dokumen yang cocok dengan filter ini</td></tr>';
    return;
  }

  els.documentsTbody.innerHTML = docs
    .map((doc) => {
      return `
        <tr>
          <td>
            <div class="doc-title-cell">
              <span class="doc-icon-box" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
                  <path d="M14 2v4a2 2 0 0 0 2 2h4" />
                </svg>
              </span>
              <div>
                <div class="doc-title-text">${escapeHtml(doc.title)}</div>
                <div class="mono-meta">${escapeHtml(doc.original_name)}</div>
              </div>
            </div>
          </td>
          <td><span class="cat-tag">${escapeHtml(doc.category)}</span></td>
          <td>
            <div>${escapeHtml(doc.owner_name)}</div>
            <div class="mono-meta">${escapeHtml(doc.owner_email)}</div>
          </td>
          <td class="align-right num-cell">${formatBytes(doc.size_bytes)}</td>
          <td class="num-cell">${formatDate(doc.created_at)}</td>
          <td class="align-right">
            <div class="row-actions">
              <a class="icon-btn" href="/api/documents/${doc.id}/download" title="Unduh dokumen" aria-label="Unduh ${escapeHtml(doc.title)}">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
              </a>
              <button type="button" class="icon-btn icon-btn-danger" data-delete-doc="${doc.id}" title="Hapus dokumen" aria-label="Hapus ${escapeHtml(doc.title)}">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M3 6h18" />
                  <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                  <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                </svg>
              </button>
            </div>
          </td>
        </tr>
      `;
    })
    .join('');
}

async function runMapReduce() {
  els.runMapreduceBtn.disabled = true;
  try {
    const res = await apiFetch('/api/analytics/mapreduce', { method: 'POST' });
    const { pipeline, topTerms, byCategory, byExtension, totalDurationMs } = res;

    els.mrMapMs.textContent = `${pipeline.map.durationMs} ms`;
    els.mrMapPairs.textContent = String(pipeline.map.pairsEmitted);
    els.mrMapMeta.textContent = `${pipeline.map.workers} worker · ${pipeline.map.documentsProcessed} dokumen (${pipeline.map.textDocumentsProcessed} teks)`;

    els.mrShuffleMs.textContent = `${pipeline.shuffle.durationMs} ms`;
    els.mrShuffleKeys.textContent = String(pipeline.shuffle.uniqueWordKeys);
    els.mrShuffleMeta.textContent = `${pipeline.shuffle.uniqueCategoryKeys} kategori · ${pipeline.shuffle.uniqueExtensionKeys} ekstensi`;

    els.mrReduceMs.textContent = `${pipeline.reduce.durationMs} ms`;
    els.mrReduceWords.textContent = String(pipeline.reduce.totalWordsIndexed);
    els.mrReduceMeta.textContent = `${pipeline.reduce.topTermsCount} istilah teratas diringkas`;

    els.mrTotalDuration.textContent = `Total ${totalDurationMs} ms`;

    if (!topTerms || topTerms.length === 0) {
      els.mrTermsChart.innerHTML =
        '<div class="empty-state">Belum ada dokumen teks (.txt, .md, .csv, .json) untuk diindeks</div>';
    } else {
      const maxCount = topTerms[0].count || 1;
      els.mrTermsChart.innerHTML = topTerms
        .map((item, idx) => {
          const widthPct = Math.max(6, Math.round((item.count / maxCount) * 100));
          return `
            <div class="term-bar-row">
              <span class="term-label" title="${escapeHtml(item.term)}">${escapeHtml(item.term)}</span>
              <div class="term-track">
                <div class="term-fill ${idx === 0 ? 'is-top' : ''}" style="width: ${widthPct}%"></div>
              </div>
              <span class="term-count">${item.count} (${item.share}%)</span>
            </div>
          `;
        })
        .join('');
    }

    const catHtml = (byCategory || [])
      .map(
        (c) => `
          <div class="kv-row">
            <span class="kv-key">${escapeHtml(c.category)}</span>
            <span class="mono-meta">${c.count} file · ${formatBytes(c.bytes)}</span>
          </div>
        `
      )
      .join('');

    const extHtml = (byExtension || [])
      .map(
        (e) => `
          <div class="kv-row">
            <span class="kv-key mono-meta">${escapeHtml(e.extension)}</span>
            <span class="mono-meta">${e.count} file · ${formatBytes(e.bytes)}</span>
          </div>
        `
      )
      .join('');

    els.mrBreakdown.innerHTML =
      `<div class="breakdown-group-label">Per kategori</div>${catHtml || '<div class="empty-state">Kosong</div>'}` +
      `<div class="breakdown-group-label">Per ekstensi</div>${extHtml || '<div class="empty-state">Kosong</div>'}`;
  } catch (err) {
    if (err.status === 401) {
      showAuthScreen();
      return;
    }
    showToast(err.message);
  } finally {
    els.runMapreduceBtn.disabled = false;
  }
}

async function loadUsers() {
  try {
    const data = await apiFetch('/api/admin/users');
    if (!data.users || data.users.length === 0) {
      els.usersTbody.innerHTML = '<tr><td colspan="5" class="empty-cell">Belum ada pengguna</td></tr>';
      return;
    }

    els.usersTbody.innerHTML = data.users
      .map((u) => {
        const isSelf = state.user && u.id === state.user.id;
        const nextRole = u.role === 'admin' ? 'user' : 'admin';
        return `
          <tr>
            <td>${escapeHtml(u.name)}</td>
            <td class="mono-meta">${escapeHtml(u.email)}</td>
            <td><span class="role-tag ${u.role === 'admin' ? 'is-admin' : ''}">${escapeHtml(u.role)}</span></td>
            <td class="align-right num-cell">${u.document_count}</td>
            <td class="align-right">
              <button
                type="button"
                class="btn btn-secondary btn-compact"
                data-toggle-role-id="${u.id}"
                data-next-role="${nextRole}"
                ${isSelf ? 'disabled title="Tidak dapat mengubah peran akun sendiri"' : ''}
              >
                Jadikan ${nextRole}
              </button>
            </td>
          </tr>
        `;
      })
      .join('');
  } catch (err) {
    if (err.status === 401) {
      showAuthScreen();
      return;
    }
    showToast(err.message);
  }
}

async function loadResources() {
  try {
    const data = await apiFetch('/api/system/resources');
    updateCloudFooter(data.storage, data.database);

    els.resMemoryRss.textContent = `${data.runtime.memoryRssMb} MB`;
    els.resMemoryHeap.textContent = `Heap terpakai ${data.runtime.memoryHeapUsedMb} MB`;
    els.resUptime.textContent = `${data.runtime.uptimeSec} dtk`;
    els.resNodeVersion.textContent = data.runtime.nodeVersion;
    els.resCpuCount.textContent = String(data.runtime.cpuCount);
    els.resPlatform.textContent = data.runtime.platform;

    const rows = [
      ['Cloud Provider', data.cloud.provider],
      ['Service / App', data.cloud.containerAppName],
      ['Region', data.cloud.region],
      ['Revision', data.cloud.revision],
      ['Hostname Container', data.runtime.hostname],
      ['Driver Storage', `${data.storage.label} (${data.storage.container})`],
      ['Driver Database', data.database.label],
      ['Keamanan Sesi', data.security.authMethod]
    ];

    els.resourceKvList.innerHTML = rows
      .map(
        ([k, v]) => `
          <div class="kv-row">
            <span class="kv-key">${escapeHtml(k)}</span>
            <span class="mono-meta">${escapeHtml(v)}</span>
          </div>
        `
      )
      .join('');

    els.flowComputeLabel.textContent = data.cloud.provider;
    els.flowStorageLabel.textContent = data.storage.label;
    els.flowDbLabel.textContent = data.database.label;
  } catch (err) {
    if (err.status === 401) {
      showAuthScreen();
      return;
    }
    showToast(err.message);
  }
}

// Event bindings
els.authTabs.forEach((tab) => {
  tab.addEventListener('click', () => setAuthMode(tab.dataset.authMode));
});

document.querySelectorAll('[data-fill-demo]').forEach((btn) => {
  btn.addEventListener('click', () => {
    setAuthMode('login');
    if (btn.dataset.fillDemo === 'admin') {
      els.authEmail.value = 'admin@arsipcloud.id';
      els.authPassword.value = 'admin123';
    } else {
      els.authEmail.value = 'salsa@arsipcloud.id';
      els.authPassword.value = 'user123';
    }
    els.authError.classList.add('hidden');
  });
});

els.authForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  els.authError.classList.add('hidden');
  els.authSubmit.disabled = true;

  const isRegister = state.authMode === 'register';
  const endpoint = isRegister ? '/api/auth/register' : '/api/auth/login';
  const payload = {
    email: els.authEmail.value.trim(),
    password: els.authPassword.value
  };
  if (isRegister) {
    payload.name = els.authName.value.trim();
  }

  try {
    const data = await apiFetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    els.authPassword.value = '';
    showAppShell(data.user);
    loadHealthBadge();
  } catch (err) {
    els.authError.textContent = err.message;
    els.authError.classList.remove('hidden');
  } finally {
    els.authSubmit.disabled = false;
  }
});

els.logoutBtn.addEventListener('click', async () => {
  try {
    await apiFetch('/api/auth/logout', { method: 'POST' });
  } catch {
    // Ignore logout network error and reset local UI state.
  }
  showAuthScreen();
});

els.navButtons.forEach((btn) => {
  btn.addEventListener('click', () => switchView(btn.dataset.view));
});

els.mobileMenuBtn.addEventListener('click', () => {
  els.sidebar.classList.add('is-open');
  els.sidebarBackdrop.classList.remove('hidden');
});

els.sidebarBackdrop.addEventListener('click', closeMobileSidebar);

els.toggleUploadBtn.addEventListener('click', () => {
  els.uploadPanel.classList.toggle('hidden');
});

els.closeUploadBtn.addEventListener('click', () => {
  els.uploadPanel.classList.add('hidden');
});

els.uploadForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  els.uploadError.classList.add('hidden');
  const file = els.docFile.files[0];
  if (!file) {
    els.uploadError.textContent = 'Pilih file dokumen terlebih dahulu';
    els.uploadError.classList.remove('hidden');
    return;
  }

  const formData = new FormData();
  formData.append('file', file);
  if (els.docTitle.value.trim()) {
    formData.append('title', els.docTitle.value.trim());
  }
  formData.append('category', els.docCategory.value);

  els.uploadSubmitBtn.disabled = true;
  try {
    await apiFetch('/api/documents', { method: 'POST', body: formData });
    els.uploadForm.reset();
    els.uploadPanel.classList.add('hidden');
    showToast('Dokumen tersimpan di cloud storage');
    await loadDocuments();
  } catch (err) {
    els.uploadError.textContent = err.message;
    els.uploadError.classList.remove('hidden');
  } finally {
    els.uploadSubmitBtn.disabled = false;
  }
});

els.searchInput.addEventListener('input', () => {
  clearTimeout(searchDebounce);
  searchDebounce = setTimeout(() => {
    state.searchQuery = els.searchInput.value;
    loadDocuments();
  }, 200);
});

els.categoryFilters.forEach((pill) => {
  pill.addEventListener('click', () => {
    state.selectedCategory = pill.dataset.category;
    els.categoryFilters.forEach((p) => {
      p.classList.toggle('is-active', p === pill);
    });
    loadDocuments();
  });
});

els.documentsTbody.addEventListener('click', async (event) => {
  const deleteBtn = event.target.closest('[data-delete-doc]');
  if (!deleteBtn) return;
  const docId = deleteBtn.dataset.deleteDoc;
  deleteBtn.disabled = true;
  try {
    await apiFetch(`/api/documents/${docId}`, { method: 'DELETE' });
    showToast('Dokumen dihapus dari penyimpanan');
    await loadDocuments();
  } catch (err) {
    showToast(err.message);
    deleteBtn.disabled = false;
  }
});

els.runMapreduceBtn.addEventListener('click', runMapReduce);

els.usersTbody.addEventListener('click', async (event) => {
  const btn = event.target.closest('[data-toggle-role-id]');
  if (!btn) return;
  const targetId = btn.dataset.toggleRoleId;
  const nextRole = btn.dataset.nextRole;
  btn.disabled = true;
  try {
    await apiFetch(`/api/admin/users/${targetId}/role`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: nextRole })
    });
    showToast(`Peran pengguna diubah menjadi ${nextRole}`);
    await loadUsers();
  } catch (err) {
    showToast(err.message);
    btn.disabled = false;
  }
});

els.refreshResourcesBtn.addEventListener('click', loadResources);

async function bootstrap() {
  await loadHealthBadge();
  try {
    const data = await apiFetch('/api/auth/me');
    showAppShell(data.user);
  } catch {
    showAuthScreen();
  }
}

bootstrap();
