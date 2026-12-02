/* ===== utils.js ===== */
const MAX_EXTRACT_SIZE = 2 * 1024 * 1024;
const BINARY_EXT = /\.(png|jpe?g|gif|webp|ico|svg|pdf|zip|gz|tar|tgz|rar|7z|woff2?|ttf|eot|otf|mp3|mp4|webm|wasm|so|dll|exe|bin|lock|min\.js|min\.css|map)$/i;
const BINARY_DIRS = /(^|\/)(node_modules|\.git|dist|build|\.next|coverage|vendor|\.idea|\.vscode)(\/|$)/i;

const statusEl = document.getElementById('status');
const preview = document.getElementById('preview');
const fetchCache = new Map();

let currentLog = '', mergedText = '';
let repoFiles = [], localFiles = [], urlData = [];
let repoMeta = { owner: '', repo: '', ref: '', archiveRef: '' };
function debounce(fn, delay = 300) {
  let timer = null;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}
function getSeparatorMode() { return document.getElementById('separatorMode').value; }
function getCustomSeparator(path) {
let tpl = document.getElementById('customSeparator').value || '--- {path} ---';
tpl = tpl.replace(/\\n/g, '\n').replace(/\\t/g, '\t');
return tpl.replace(/\{path\}/g, path);
}
function shouldIncludeHeaders() { return getSeparatorMode() === 'headers'; } // backward compat
document.getElementById('repoUrl').addEventListener('input', () => {
  repoMeta = { owner: '', repo: '', ref: '', archiveRef: '' };
});

function getDisplayBinary(f) {
  if (f.overrideBinary !== undefined) return f.overrideBinary;
  return f.isBinary;
}

function toggleBinaryOverride(source, idx) {
  let f;
  if (source === 'url') f = urlData[idx];
  else if (source === 'repo') f = repoFiles[idx];
  else if (source === 'local') f = localFiles[idx];
  if (!f) return;
  const current = getDisplayBinary(f);
  f.overrideBinary = !current;

  if (source === 'local') {
    // Local files don't use fetchCache — reset ok so merge re-reads the file
    f.ok = false;
    f.content = null;
  } else {
    // URL/Repo files: clear fetch cache so next merge re-fetches with new override
    if (f.raw) {
      fetchCache.delete(f.raw);
      f.fromCache = false;
      f.ok = false;
    }
  }

  if (source === 'url') renderUrlList();
  else if (source === 'repo') renderRepoList();
  else if (source === 'local') renderLocal();
}

function saveAs(content, fileName) {
  const anchor = document.createElement("a");
  const isBlob = content.toString().indexOf("Blob") > -1;
  let url = content;
  if (isBlob) url = window.URL.createObjectURL(content);
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  if (isBlob) window.URL.revokeObjectURL(url);
}

function getUserRepoZip(username, repository, ref) {
  if (ref) return `https://api.github.com/repos/${username}/${repository}/zipball/${ref}`;
  return `https://api.github.com/repos/${username}/${repository}/zipball`;
}

function downloadUserRepo(username, repository, ref) {
  saveAs(getUserRepoZip(username, repository, ref), repository + (ref ? '-' + ref.slice(0, 8) : '') + '.zip');
}

function parseGitHubUrl(input) {
  const url = new URL(input);
  if (url.hostname !== 'github.com') return null;
  const parts = url.pathname.split('/').filter(Boolean);
  if (parts.length < 2) return null;
  const owner = parts[0], repo = parts[1].replace(/\.git$/, '');
  let ref = null, isCommit = false;
  if (parts[2] === 'tree' && parts[3]) ref = parts[3];
  else if (parts[2] === 'commit' && parts[3]) { ref = parts[3]; isCommit = true; }
  else if (parts[2] === 'archive' && parts[3] === 'refs') {
    if (parts[4] === 'tags' && parts[5]) ref = parts[5];
    else if (parts[4] === 'heads' && parts[5]) ref = parts[5];
  } else if (parts[2] === 'releases' && parts[3] === 'tag' && parts[4]) ref = parts[4];
  else if (parts[2] === 'tags' && parts[3]) ref = parts[3];
  return { owner, repo, ref, isCommit };
}

async function resolveArchiveRef(owner, repo, ref, isCommit) {
  if (!ref) {
    const metaRes = await fetch(`https://api.github.com/repos/${owner}/${repo}`);
    if (!metaRes.ok) throw new Error(`Repo API ${metaRes.status}`);
    ref = (await metaRes.json()).default_branch;
    isCommit = false;
  }
  if (isCommit) return { ref, archiveRef: ref };
  const commitRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/commits/${encodeURIComponent(ref)}`);
  if (commitRes.ok) return { ref, archiveRef: (await commitRes.json()).sha };
  return { ref, archiveRef: ref };
}

function isContentBinary(buffer) {
  const sample = new Uint8Array(buffer.slice(0, 8192));
  let nullCount = 0, nonText = 0;
  for (let i = 0; i < sample.length; i++) {
    const b = sample[i];
    if (b === 0) nullCount++;
    if (b > 0x7F && b < 0xC0) nonText++;
  }
  if (nullCount > 0) return true;
  if (sample.length > 0 && nonText / sample.length > 0.1) return true;
  return false;
}

function loadJSZip() {
  return new Promise((resolve, reject) => {
    if (window.JSZip) { resolve(window.JSZip); return; }
    showStatus('📦 Loading zip support (JSZip)...', 'loading');
    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
    script.onload = () => { clearStatus(); resolve(window.JSZip); };
    script.onerror = () => reject(new Error('Failed to load JSZip library'));
    document.head.appendChild(script);
  });
}

function showStatus(m, t) { statusEl.innerHTML = m; statusEl.className = 'status ' + t; statusEl.style.display = 'block'; }
function clearStatus() { statusEl.style.display = 'none'; }

function fmtSize(b) {
  return !b && b !== 0 ? '' :
    b < 1024 ? b + ' B' :
    b < 1048576 ? (b / 1024).toFixed(1) + ' KB' :
    (b / 1048576).toFixed(2) + ' MB';
}

function isBin(p) { return BINARY_EXT.test(p) || BINARY_DIRS.test(p); }

function mimeOf(p) {
  const e = p.split('.').pop().toLowerCase();
  return ({ png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', pdf: 'application/pdf', zip: 'application/zip', gz: 'application/gzip', tar: 'application/x-tar', mp3: 'audio/mpeg', mp4: 'video/mp4', wasm: 'application/wasm', ttf: 'font/ttf', woff: 'font/woff', woff2: 'font/woff2' })[e] || 'application/octet-stream';
}

function toRaw(u) {
  try {
    const url = new URL(u.trim());
    if (url.hostname === 'raw.githubusercontent.com') return url.toString().split('#')[0];
    if (url.hostname === 'github.com') {
      const p = url.pathname.split('/').filter(Boolean);
      if ((p[2] === 'blob' || p[2] === 'tree') && p.length >= 5) return `https://raw.githubusercontent.com/${p[0]}/${p[1]}/${p[3]}/${p.slice(4).join('/')}`;
    }
  } catch (_) { }
  return u.trim();
}

function arrToB64(buf) {
  const b = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.slice(i, i + 8192));
  return btoa(s);
}

function wrapB64(s) { return s.length > 500 ? s.match(/.{1,76}/g).join('\n') : s; }

function binEntry(path, size, mime, b64, mode) {
  if (mode === 'skip') return `\n\n/* ===== ${path} — SKIPPED ===== */\n`;
  if (mode === 'stub') return `\n\n/* ===== ${path} (BINARY — skipped, ${fmtSize(size)}, ${mime}) ===== */\n/* [Not included] */\n`;
  return `\n\n/* ===== ${path} (BINARY, base64, ${fmtSize(size)}, ${mime}) ===== */\n${wrapB64(b64)}\n`;
}

async function copyToClipboard(text) {
  if (!text) return;
  if (navigator.clipboard && window.isSecureContext) {
    try { await navigator.clipboard.writeText(text); showStatus('📋 Copied to clipboard', 'success'); return; } catch (_) { }
  }
  const ta = document.getElementById('hiddenCopyArea'); ta.value = text;
  const sx = window.scrollX, sy = window.scrollY;
  ta.focus({ preventScroll: true }); ta.select(); ta.setSelectionRange(0, text.length);
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (_) { }
  window.scrollTo(sx, sy); ta.blur(); ta.value = '';
  showStatus(ok ? '📋 Copied to clipboard' : '❌ Copy failed — please copy manually', ok ? 'success' : 'error');
}

function generateLog(entries, source) {
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const ok = entries.filter(e => e.ok), fail = entries.filter(e => !e.ok);
  const sep = getSeparatorMode();
  const sepDetail = sep === 'custom' 
    ? `custom ("${document.getElementById('customSeparator').value || '--- {path} ---'}")`
    : sep;
  
  let log = `=== MERGE LOG ===\nTimestamp : ${ts}\nSource    : ${source}\nTotal     : ${entries.length}\nMerged    : ${ok.length}\nFailed    : ${fail.length}\nOutput    : ${document.getElementById('filename').value}\nSeparator : ${sepDetail}\n`;
  log += `\n--- SUCCESSFULLY MERGED (${ok.length}) ---\n`;
  ok.forEach((e, i) => { log += `  ${i + 1}. ${e.path}\n     Size: ${fmtSize(e.size)} | Type: ${e.isBinary ? 'BINARY' : 'TEXT'}\n`; });
  log += `\n--- FAILED (${fail.length}) ---\n`;
  fail.forEach((e, i) => { log += `  ${i + 1}. ${e.path}\n     Error: ${e.error || 'Unknown'}\n`; });
  log += `=== END LOG ===\n`;
  currentLog = log;
  document.getElementById('logPreview').textContent = log;
  document.getElementById('logSection').style.display = 'block';
  document.getElementById('saveLogBtn').style.display = 'inline-block';
}

function enableDragSort(container, onReorder) {
  let dragIdx = null;
  container.querySelectorAll('.file-item').forEach(item => {
    const i = parseInt(item.dataset.idx);
    const handle = item.querySelector('.drag-handle');
    if (handle) {
      handle.ondragstart = e => { dragIdx = i; item.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; };
      handle.ondragover = e => { e.preventDefault(); item.classList.add('drag-over'); };
      handle.ondragleave = () => item.classList.remove('drag-over');
      handle.ondrop = e => { e.preventDefault(); item.classList.remove('drag-over'); if (dragIdx !== null && dragIdx !== i) onReorder(dragIdx, i); };
      handle.ondragend = () => { item.classList.remove('dragging'); dragIdx = null; };
    }
    item.querySelectorAll('.order-btn').forEach(btn => { btn.onclick = () => onReorder(parseInt(btn.dataset.idx), btn.dataset.move === 'up' ? parseInt(btn.dataset.idx) - 1 : parseInt(btn.dataset.idx) + 1); });
  });
}
function sortFileList(list, value, nameKey) {
  if (value === 'custom') return;
  list.sort((a, b) => {
    switch (value) {
      case 'name-asc':  return a[nameKey].localeCompare(b[nameKey]);
      case 'name-desc': return b[nameKey].localeCompare(a[nameKey]);
      case 'size-asc':  return (a.size || 0) - (b.size || 0);
      case 'size-desc': return (b.size || 0) - (a.size || 0);
    }
  });
}