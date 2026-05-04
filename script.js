// ============================================================
// script.js — RajXShare (Transfer.sh only, no Firebase Storage)
// ============================================================

import {
  auth, db, googleProvider,
  signInWithPopup, signOut, onAuthStateChanged,
  collection, doc, setDoc, getDoc, updateDoc, deleteDoc,
  getDocs, query, where, orderBy, limit, increment, serverTimestamp
} from './firebase.js';

const $ = id => document.getElementById(id);
const qs = sel => document.querySelector(sel);
const qsa = sel => document.querySelectorAll(sel);

let currentUser = null;
let deferredInstallPrompt = null;
let isStandalone = false;

// ── PWA Detection ─────────────────────────────────────────────
function detectPWAMode() {
  isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true ||
    document.referrer.includes('android-app://');

  updateDownloadButtonVisibility();

  if (isStandalone) {
    $('install-banner')?.classList.add('hidden');
  }

  window.matchMedia('(display-mode: standalone)').addEventListener('change', e => {
    isStandalone = e.matches;
    updateDownloadButtonVisibility();
  });
}

function updateDownloadButtonVisibility() {
  qsa('.download-btn-wrap').forEach(el => {
    el.classList.toggle('pwa-hidden', isStandalone);
  });
  const installBtn = $('install-btn');
  if (installBtn) installBtn.style.display = isStandalone ? 'none' : '';
}

// ── Loading Screen ────────────────────────────────────────────
function hideLoading() {
  setTimeout(() => {
    $('loading-screen').classList.add('hidden');
  }, 1800);
}

// ── Toast ──────────────────────────────────────────────────────
function toast(msg, type = 'info', duration = 3500) {
  const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
  const container = $('toast-container');
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.innerHTML = `<span class="toast-icon">${icons[type]}</span><span>${msg}</span>`;
  container.appendChild(t);
  setTimeout(() => {
    t.classList.add('out');
    setTimeout(() => t.remove(), 300);
  }, duration);
}

// ── Auth ───────────────────────────────────────────────────────
async function loginWithGoogle() {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const user = result.user;
    await setDoc(doc(db, 'users', user.uid), {
      uid: user.uid,
      name: user.displayName,
      email: user.email,
      photo: user.photoURL,
      joinedAt: serverTimestamp(),
      isAdmin: false
    }, { merge: true });
    toast('Login successful! Welcome ' + user.displayName.split(' ')[0], 'success');
  } catch (err) {
    toast('Login failed: ' + err.message, 'error');
  }
}

async function logout() {
  await signOut(auth);
  toast('Logged out successfully', 'info');
  closeProfileDropdown();
}

// ── Auth State ─────────────────────────────────────────────────
onAuthStateChanged(auth, user => {
  currentUser = user;
  if (user) {
    showApp(user);
    loadDashboardStats();
    loadMyLinks();
    loadMyFiles();
  } else {
    showAuthScreen();
  }
  hideLoading();
});

function showApp(user) {
  $('auth-screen').style.display = 'none';
  $('app').classList.add('visible');
  const avatarEl = $('user-avatar');
  if (user.photoURL) {
    avatarEl.innerHTML = `<img src="${user.photoURL}" class="user-avatar" alt="Avatar" onclick="toggleProfileDropdown()">`;
  } else {
    const initials = user.displayName?.split(' ').map(n => n[0]).join('').slice(0, 2) || '??';
    avatarEl.innerHTML = `<div class="user-avatar-placeholder" onclick="toggleProfileDropdown()">${initials}</div>`;
  }
  $('pd-name').textContent = user.displayName || 'User';
  $('pd-email').textContent = user.email;
}

function showAuthScreen() {
  $('auth-screen').style.display = 'flex';
  $('app').classList.remove('visible');
  $('user-avatar').innerHTML = '';
}

// ── Profile Dropdown ──────────────────────────────────────────
function toggleProfileDropdown() {
  $('profile-dropdown').classList.toggle('open');
}
function closeProfileDropdown() {
  $('profile-dropdown').classList.remove('open');
}
document.addEventListener('click', e => {
  if (!e.target.closest('#user-avatar') && !e.target.closest('#profile-dropdown')) {
    closeProfileDropdown();
  }
});

// ── Navigation ─────────────────────────────────────────────────
function switchPage(pageId) {
  qsa('.page').forEach(p => p.classList.remove('active'));
  qsa('.bottom-nav-item').forEach(b => b.classList.remove('active'));
  qsa('.nav-tab').forEach(t => t.classList.remove('active'));
  $(`page-${pageId}`)?.classList.add('active');
  qs(`[data-page="${pageId}"]`)?.classList.add('active');
  closeProfileDropdown();
}

// ── Utility ────────────────────────────────────────────────────
function generateId(len = 10) {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let id = '';
  for (let i = 0; i < len; i++) id += chars[Math.floor(Math.random() * chars.length)];
  return id;
}

function formatBytes(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1048576).toFixed(1) + ' MB';
}

function formatDate(ts) {
  if (!ts) return 'Unknown';
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function timeAgo(ts) {
  if (!ts) return '';
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  const diff = Date.now() - d.getTime();
  if (diff < 60000) return 'Just now';
  if (diff < 3600000) return Math.floor(diff / 60000) + 'm ago';
  if (diff < 86400000) return Math.floor(diff / 3600000) + 'h ago';
  return Math.floor(diff / 86400000) + 'd ago';
}

function getFileIcon(name) {
  const ext = name.split('.').pop().toLowerCase();
  const icons = {
    pdf: '📄', doc: '📝', docx: '📝', xls: '📊', xlsx: '📊',
    ppt: '📋', pptx: '📋', zip: '🗜️', rar: '🗜️',
    mp4: '🎬', mov: '🎬', avi: '🎬', mkv: '🎬',
    mp3: '🎵', wav: '🎵', aac: '🎵', ogg: '🎵',
    jpg: '🖼️', jpeg: '🖼️', png: '🖼️', gif: '🖼️', webp: '🖼️',
    txt: '📃', html: '🌐', js: '⚙️', json: '⚙️',
  };
  return icons[ext] || '📁';
}

async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Link copied to clipboard!', 'success');
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta);
    ta.select(); document.execCommand('copy');
    document.body.removeChild(ta);
    toast('Link copied!', 'success');
  }
}

function shareOnWhatsApp(url, text = 'Check this out!') {
  const msg = encodeURIComponent(`${text}\n${url}`);
  window.open(`https://wa.me/?text=${msg}`, '_blank');
}

function getBaseURL() {
  return window.location.origin + window.location.pathname.replace('index.html', '');
}

// ── Dashboard Stats ────────────────────────────────────────────
async function loadDashboardStats() {
  if (!currentUser) return;
  try {
    const linksSnap = await getDocs(query(collection(db, 'links'), where('ownerId', '==', currentUser.uid)));
    const filesSnap = await getDocs(query(collection(db, 'files'), where('ownerId', '==', currentUser.uid)));
    $('stat-links').textContent = linksSnap.size;
    $('stat-files').textContent = filesSnap.size;
    let views = 0;
    linksSnap.forEach(d => views += (d.data().views || 0));
    filesSnap.forEach(d => views += (d.data().downloads || 0));
    $('stat-views').textContent = views;
  } catch (err) {
    console.error('Stats error:', err);
  }
}

// ════════════════════════════════════════════════════════════════
// 🔗 PRIVATE LINK SHARING
// ════════════════════════════════════════════════════════════════

async function createPrivateLink() {
  if (!currentUser) { toast('Please login first', 'error'); return; }

  const content  = $('link-content').value.trim();
  const password = $('link-password').value.trim();
  const expiry   = $('link-expiry').value;
  const usePass  = $('link-use-password').checked;

  if (!content) { toast('Please enter some content or URL', 'warning'); return; }

  const btn = $('create-link-btn');
  btn.disabled = true;
  btn.innerHTML = '⏳ Creating...';

  try {
    const linkId = generateId(12);
    const expiresAt = expiry === 'never' ? null :
      new Date(Date.now() + (expiry === '24h' ? 86400000 : 604800000));

    const linkData = {
      id: linkId,
      content,
      password: usePass && password ? password : null,
      hasPassword: usePass && !!password,
      ownerId: currentUser.uid,
      ownerName: currentUser.displayName,
      createdAt: serverTimestamp(),
      expiresAt: expiresAt ? expiresAt.toISOString() : null,
      views: 0,
      isActive: true
    };

    await setDoc(doc(db, 'links', linkId), linkData);

    const shareURL = `${getBaseURL()}view.html?type=link&id=${linkId}`;
    showLinkResult(shareURL);
    toast('Private link created!', 'success');
    loadDashboardStats();
    loadMyLinks();
  } catch (err) {
    toast('Error: ' + err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '🔗 Create Private Link';
  }
}

function showLinkResult(url) {
  const el = $('link-result');
  el.classList.add('visible');
  $('link-result-url').textContent = url;
  el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// ── My Links List ──────────────────────────────────────────────
async function loadMyLinks() {
  if (!currentUser) return;
  const container = $('my-links-list');
  container.innerHTML = '<div class="empty-state"><div class="skeleton" style="height:80px;border-radius:12px;margin-bottom:10px"></div></div>';

  try {
    const snap = await getDocs(query(
      collection(db, 'links'),
      where('ownerId', '==', currentUser.uid),
      orderBy('createdAt', 'desc'),
      limit(20)
    ));

    $('links-count').textContent = snap.size;

    if (snap.empty) {
      container.innerHTML = `<div class="empty-state"><div class="es-icon">🔗</div><div class="es-text">No links yet</div><div class="es-hint">Create your first private link above</div></div>`;
      return;
    }

    container.innerHTML = '';
    snap.forEach(d => {
      const link = d.data();
      const shareURL = `${getBaseURL()}view.html?type=link&id=${link.id}`;
      const preview = link.content.length > 60 ? link.content.slice(0, 60) + '…' : link.content;
      const expired = link.expiresAt && new Date(link.expiresAt) < new Date();

      container.innerHTML += `
        <div class="item-card" id="link-${link.id}">
          <div class="item-header">
            <div class="item-type-icon">🔗</div>
            <div style="flex:1;min-width:0">
              <div class="item-title">${preview}</div>
              <div class="item-meta">
                <span>📅 ${timeAgo(link.createdAt)}</span>
                ${link.hasPassword ? '<span>🔐 Password</span>' : ''}
                ${expired ? '<span class="text-danger">⏰ Expired</span>' : ''}
              </div>
            </div>
          </div>
          <div class="item-stats">
            <div class="item-stat"><span class="item-stat-icon">👁️</span> ${link.views || 0} views</div>
            <div class="item-stat"><span class="item-stat-icon">🟢</span> ${expired ? 'Expired' : 'Active'}</div>
          </div>
          <div class="item-actions">
            <button class="btn btn-outline-primary btn-sm" onclick="copyToClipboard('${shareURL}')">📋 Copy</button>
            <button class="btn btn-secondary btn-sm" onclick="shareOnWhatsApp('${shareURL}', 'Check my private content!')">💬 WhatsApp</button>
            <button class="btn btn-danger btn-sm" onclick="deleteLink('${link.id}')">🗑️</button>
          </div>
        </div>`;
    });
  } catch (err) {
    container.innerHTML = `<div class="empty-state"><div class="es-icon">⚠️</div><div class="es-text">Error loading links</div></div>`;
    console.error(err);
  }
}

async function deleteLink(id) {
  if (!confirm('Delete this link? It will stop working immediately.')) return;
  try {
    await deleteDoc(doc(db, 'links', id));
    document.getElementById(`link-${id}`)?.remove();
    toast('Link deleted', 'success');
    loadDashboardStats();
  } catch (err) {
    toast('Error deleting link', 'error');
  }
}

// ════════════════════════════════════════════════════════════════
// 📁 FILE SHARING — Transfer.sh ONLY
// ════════════════════════════════════════════════════════════════

let selectedFile = null;

function handleFileDrop(e) {
  e.preventDefault();
  $('file-drop').classList.remove('dragover');
  const file = e.dataTransfer?.files[0] || e.target.files[0];
  if (file) previewFile(file);
}

function previewFile(file) {
  selectedFile = file;
  const wrap = $('file-preview');
  wrap.classList.add('visible');
  $('preview-icon').textContent = getFileIcon(file.name);
  $('preview-name').textContent = file.name;
  $('preview-size').textContent = formatBytes(file.size) + ' — Will upload via Transfer.sh';
}

async function uploadFile() {
  if (!currentUser) { toast('Please login first', 'error'); return; }
  if (!selectedFile) { toast('Please select a file first', 'warning'); return; }

  const btn = $('upload-file-btn');
  btn.disabled = true;
  btn.innerHTML = '⏳ Uploading...';

  const progress = $('upload-progress-wrap');
  progress.classList.add('visible');
  $('up-file-icon').textContent = getFileIcon(selectedFile.name);
  $('up-file-name').textContent = selectedFile.name;
  $('up-file-size').textContent = formatBytes(selectedFile.size);

  try {
    const fileId = generateId(14);
    const expiresAt = new Date(Date.now() + 30 * 86400000);

    // ── Sirf Transfer.sh ──────────────────────────────────────
    const downloadURL = await uploadToTransferSh();

    await setDoc(doc(db, 'files', fileId), {
      id: fileId,
      fileName: selectedFile.name,
      fileSize: selectedFile.size,
      fileType: selectedFile.type,
      fileURL: downloadURL,
      ownerId: currentUser.uid,
      ownerName: currentUser.displayName,
      createdAt: serverTimestamp(),
      expiresAt: expiresAt.toISOString(),
      downloads: 0,
      storage: 'transfer.sh'
    });

    const shareURL = `${getBaseURL()}view.html?type=file&id=${fileId}`;
    showFileResult(shareURL);
    toast('File uploaded successfully!', 'success');
    selectedFile = null;
    $('file-input').value = '';
    $('file-preview').classList.remove('visible');
    loadDashboardStats();
    loadMyFiles();
  } catch (err) {
    toast('Upload failed: ' + err.message, 'error');
    console.error(err);
  } finally {
    btn.disabled = false;
    btn.innerHTML = '📤 Upload & Share';
    setTimeout(() => progress.classList.remove('visible'), 2000);
  }
}

async function uploadToTransferSh() {
  $('progress-status').textContent = 'Uploading to Transfer.sh...';
  $('progress-bar').style.width = '30%';
  $('progress-pct').textContent = '30%';

  const resp = await fetch(`https://transfer.sh/${encodeURIComponent(selectedFile.name)}`, {
    method: 'PUT',
    body: selectedFile,
    headers: { 'Max-Days': '30' }
  });

  if (!resp.ok) throw new Error('Transfer.sh upload failed. Try again.');

  $('progress-bar').style.width = '100%';
  $('progress-pct').textContent = '100%';
  $('progress-status').textContent = 'Upload complete!';

  const url = await resp.text();
  return url.trim();
}

function showFileResult(url) {
  const el = $('file-result');
  el.classList.add('visible');
  $('file-result-url').textContent = url;
  el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// ── My Files List ──────────────────────────────────────────────
async function loadMyFiles() {
  if (!currentUser) return;
  const container = $('my-files-list');
  container.innerHTML = '<div class="empty-state"><div class="skeleton" style="height:80px;border-radius:12px;margin-bottom:10px"></div></div>';

  try {
    const snap = await getDocs(query(
      collection(db, 'files'),
      where('ownerId', '==', currentUser.uid),
      orderBy('createdAt', 'desc'),
      limit(20)
    ));

    $('files-count').textContent = snap.size;

    if (snap.empty) {
      container.innerHTML = `<div class="empty-state"><div class="es-icon">📁</div><div class="es-text">No files yet</div><div class="es-hint">Upload your first file above</div></div>`;
      return;
    }

    container.innerHTML = '';
    snap.forEach(d => {
      const file = d.data();
      const shareURL = `${getBaseURL()}view.html?type=file&id=${file.id}`;
      const expired = file.expiresAt && new Date(file.expiresAt) < new Date();

      container.innerHTML += `
        <div class="item-card file-card" id="file-${file.id}">
          <div class="item-header">
            <div class="item-type-icon file">${getFileIcon(file.fileName)}</div>
            <div style="flex:1;min-width:0">
              <div class="item-title">${file.fileName}</div>
              <div class="item-meta">
                <span>📅 ${timeAgo(file.createdAt)}</span>
                <span>${formatBytes(file.fileSize)}</span>
                <span>☁️ Transfer.sh</span>
              </div>
            </div>
          </div>
          <div class="item-stats">
            <div class="item-stat"><span class="item-stat-icon">⬇️</span> ${file.downloads || 0} downloads</div>
            <div class="item-stat"><span class="item-stat-icon">⏰</span> ${expired ? 'Expired' : 'Expires ' + formatDate(file.expiresAt)}</div>
          </div>
          <div class="item-actions">
            <button class="btn btn-outline-primary btn-sm" onclick="copyToClipboard('${shareURL}')">📋 Copy</button>
            <button class="btn btn-secondary btn-sm" onclick="shareOnWhatsApp('${shareURL}', 'Download this file!')">💬 WhatsApp</button>
            <button class="btn btn-danger btn-sm" onclick="deleteFile('${file.id}')">🗑️</button>
          </div>
        </div>`;
    });
  } catch (err) {
    container.innerHTML = `<div class="empty-state"><div class="es-icon">⚠️</div><div class="es-text">Error loading files</div></div>`;
    console.error(err);
  }
}

async function deleteFile(id) {
  if (!confirm('Delete this file? Receivers will lose access.')) return;
  try {
    await deleteDoc(doc(db, 'files', id));
    document.getElementById(`file-${id}`)?.remove();
    toast('File deleted', 'success');
    loadDashboardStats();
  } catch (err) {
    toast('Error deleting file', 'error');
  }
}

// ════════════════════════════════════════════════════════════════
// 📦 PWA Install
// ════════════════════════════════════════════════════════════════

window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  deferredInstallPrompt = e;
  if (!isStandalone) {
    const banner = $('install-banner');
    if (banner) banner.style.display = 'flex';
    const btn = $('install-btn');
    if (btn) btn.style.display = '';
  }
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  $('install-banner')?.classList.add('hidden');
  toast('RajXShare installed! 🎉', 'success');
});

async function installPWA() {
  if (!deferredInstallPrompt) {
    toast('Installation not available in this browser', 'warning');
    return;
  }
  deferredInstallPrompt.prompt();
  const { outcome } = await deferredInstallPrompt.userChoice;
  if (outcome === 'accepted') {
    deferredInstallPrompt = null;
    $('install-banner')?.classList.add('hidden');
  }
}

function togglePasswordField(switchEl, fieldId) {
  const field = $(fieldId);
  field.style.display = switchEl.checked ? 'block' : 'none';
}

// ── Init ───────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  detectPWAMode();

  qsa('[data-page]').forEach(btn => {
    btn.addEventListener('click', () => switchPage(btn.dataset.page));
  });

  $('google-login-btn')?.addEventListener('click', loginWithGoogle);
  $('auth-login-btn')?.addEventListener('click', loginWithGoogle);
  $('logout-btn')?.addEventListener('click', logout);

  $('create-link-btn')?.addEventListener('click', createPrivateLink);

  $('link-use-password')?.addEventListener('change', function() {
    togglePasswordField(this, 'link-password-wrap');
  });

  const dropZone = $('file-drop');
  const fileInput = $('file-input');

  dropZone?.addEventListener('click', () => fileInput.click());
  dropZone?.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('dragover'); });
  dropZone?.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
  dropZone?.addEventListener('drop', handleFileDrop);
  fileInput?.addEventListener('change', e => { if (e.target.files[0]) previewFile(e.target.files[0]); });

  $('upload-file-btn')?.addEventListener('click', uploadFile);

  $('copy-link-btn')?.addEventListener('click', () => copyToClipboard($('link-result-url').textContent));
  $('wa-link-btn')?.addEventListener('click', () => shareOnWhatsApp($('link-result-url').textContent, '🔐 Private content shared with you!'));
  $('copy-file-btn')?.addEventListener('click', () => copyToClipboard($('file-result-url').textContent));
  $('wa-file-btn')?.addEventListener('click', () => shareOnWhatsApp($('file-result-url').textContent, '📁 File shared with you!'));

  $('install-btn')?.addEventListener('click', installPWA);
  $('install-now-btn')?.addEventListener('click', installPWA);
  $('install-dismiss')?.addEventListener('click', () => $('install-banner').classList.add('hidden'));

  $('avatar-btn')?.addEventListener('click', toggleProfileDropdown);

  $('qa-link')?.addEventListener('click', () => switchPage('links'));
  $('qa-file')?.addEventListener('click', () => switchPage('files'));

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
});

// Globals
window.copyToClipboard = copyToClipboard;
window.shareOnWhatsApp = shareOnWhatsApp;
window.deleteLink = deleteLink;
window.deleteFile = deleteFile;
window.toggleProfileDropdown = toggleProfileDropdown;
window.installPWA = installPWA;
window.switchPage = switchPage;
