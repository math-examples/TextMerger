// ===================== CONSTANTS & STATE =====================
const MAX_EXTRACT_SIZE = 2 * 1024 * 1024;
const BINARY_EXT = /\.(png|jpe?g|gif|webp|ico|svg|pdf|zip|gz|tar|tgz|rar|7z|woff2?|ttf|eot|otf|mp3|mp4|webm|wasm|so|dll|exe|bin|lock|min\.js|min\.css|map)$/i;
const BINARY_DIRS = /(^|\/)(node_modules|\.git|dist|build|\.next|coverage|vendor|\.idea|\.vscode)(\/|$)/i;
const statusEl = document.getElementById('status'), preview = document.getElementById('preview');

// Fetch cache — keyed by URL (raw URL for repo files, original URL for URL mode)
const fetchCache = new Map();

let currentLog = '', mergedText = '';
let repoFiles = [], localFiles = [], urlData = [];
let repoMeta = { owner: '', repo: '', ref: '', archiveRef: '' };

// ===================== SAVEAS (exact from working site) =====================
function saveAs(content, fileName) {
    const anchor = document.createElement("a");
    const isBlob = content.toString().indexOf("Blob") > -1;
    let url = content;
    if (isBlob) {
        url = window.URL.createObjectURL(content);
    }
    anchor.href = url;
    anchor.download = fileName;
    anchor.click();
    if (isBlob) {
        window.URL.revokeObjectURL(url);
    }
}

// ===================== ZIPBALL HELPERS (exact from working site) =====================
function getUserRepoZip(username, repository) {
    const url = `https://api.github.com/repos/${username}/${repository}/zipball`;
    return url;
}

function downloadUserRepo(username, repository) {
    var url = getUserRepoZip(username, repository);
    saveAs(url, repository + '.zip');
}

// ===================== LAZY JSZIP LOADER (only when .zip uploaded) =====================
function loadJSZip() {
  return new Promise((resolve, reject) => {
    if (window.JSZip) { resolve(window.JSZip); return; }
    showStatus('📦 Loading zip support (JSZip)...', 'loading');
    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
    script.onload = () => { clearStatus(); resolve(window.JSZip); };
    script.onerror = () => { reject(new Error('Failed to load JSZip library')); };
    document.head.appendChild(script);
  });
}

// ===================== UTILITIES =====================
function showStatus(m, t) { statusEl.innerHTML = m; statusEl.className = 'status ' + t; statusEl.style.display = 'block'; }
function clearStatus() { statusEl.style.display = 'none'; }
function fmtSize(b) { return !b && b !== 0 ? '' : b < 1024 ? b + ' B' : b < 1048576 ? (b/1024).toFixed(1)+' KB' : (b/1048576).toFixed(2)+' MB'; }
function isBin(p) { return BINARY_EXT.test(p) || BINARY_DIRS.test(p); }
function mimeOf(p) { const e = p.split('.').pop().toLowerCase(); return ({png:'image/png',jpg:'image/jpeg',gif:'image/gif',pdf:'application/pdf',zip:'application/zip',wasm:'application/wasm'})[e] || 'application/octet-stream'; }
function toRaw(u) { try { const url = new URL(u.trim()); if (url.hostname === 'raw.githubusercontent.com') return url.toString().split('#')[0]; if (url.hostname === 'github.com') { const p = url.pathname.split('/').filter(Boolean); if ((p[2] === 'blob' || p[2] === 'tree') && p.length >= 5) return `https://raw.githubusercontent.com/${p[0]}/${p[1]}/${p[3]}/${p.slice(4).join('/')}`; } } catch(_){} return u.trim(); }
function arrToB64(buf) { const b = new Uint8Array(buf); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.slice(i, i+8192)); return btoa(s); }
function wrapB64(s) { return s.length > 500 ? s.match(/.{1,76}/g).join('\n') : s; }
function binEntry(path, size, mime, b64, mode) {
  if (mode === 'skip') return `\n\n/* ===== ${path} — SKIPPED ===== */\n`;
  if (mode === 'stub') return `\n\n/* ===== ${path} (BINARY — skipped, ${fmtSize(size)}, ${mime}) ===== */\n/* [Not included] */\n`;
  return `\n\n/* ===== ${path} (BINARY, base64, ${fmtSize(size)}, ${mime}) ===== */\n${wrapB64(b64)}\n`;
}

// ===================== FETCH WITH CACHE =====================
async function fetchWithCache(rawUrl, meta) {
  // Check cache first
  if (fetchCache.has(rawUrl)) {
    const cached = fetchCache.get(rawUrl);
    if (cached.ok) {
      // Return cached copy, mark as cached
      return { ...cached, fromCache: true };
    }
    // If cached but failed, re-fetch (retry)
  }
  
  // Not in cache or previously failed — fetch
  const result = { ok: false, isBinary: false, size: 0, mime: '', content: null, error: null, fromCache: false };
  try {
    const res = await fetch(rawUrl, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const ct = res.headers.get('content-type') || '';
    const buf = await res.arrayBuffer();
    result.size = buf.byteLength;
    result.mime = mimeOf(meta.path || meta.original || rawUrl);
    result.isBinary = isBin(meta.path || meta.original || rawUrl) || /image|octet|pdf|zip/.test(ct);
    if (result.isBinary && meta.mode !== 'base64') {
      result.ok = true;
    } else if (result.isBinary) {
      result.content = arrToB64(buf);
      result.ok = true;
    } else {
      result.content = new TextDecoder().decode(buf);
      result.ok = true;
    }
  } catch (e) {
    result.error = e.message;
  }
  
  // Store in cache (even failures, so we don't retry immediately unless user clicks retry)
  fetchCache.set(rawUrl, { ...result });
  return result;
}

async function copyToClipboard(text) {
  if (!text) return;
  
  // Try modern clipboard API first (no DOM manipulation, no flicker)
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      showStatus('📋 Copied to clipboard', 'success');
      return;
    } catch(e) { /* fall through to textarea method */ }
  }
  
  // Fallback: use persistent hidden textarea (no add/remove, no scroll jump)
  const ta = document.getElementById('hiddenCopyArea');
  ta.value = text;
  
  // Save scroll position
  const scrollX = window.scrollX, scrollY = window.scrollY;
  
  // Select without focusing (works in most browsers)
  ta.focus({ preventScroll: true });
  ta.select();
  ta.setSelectionRange(0, text.length);
  
  let success = false;
  try {
    success = document.execCommand('copy');
  } catch(e) {}
  
  // Restore scroll position (prevents jump)
  window.scrollTo(scrollX, scrollY);
  ta.blur();
  
  // Clear the textarea (security hygiene)
  ta.value = '';
  
  showStatus(success ? '📋 Copied to clipboard' : '❌ Copy failed — please select & copy manually', success ? 'success' : 'error');
}

function generateLog(entries, source) {
  const ts = new Date().toISOString().replace('T',' ').slice(0,19);
  const ok = entries.filter(e => e.ok), fail = entries.filter(e => !e.ok);
  let log = `=== MERGE LOG ===\nTimestamp : ${ts}\nSource    : ${source}\nTotal     : ${entries.length}\nMerged    : ${ok.length}\nFailed    : ${fail.length}\nOutput    : ${document.getElementById('filename').value}\n`;
  log += `\n--- SUCCESSFULLY MERGED (${ok.length}) ---\n`;
  ok.forEach((e, i) => { log += `  ${i+1}. ${e.path}\n     Size: ${fmtSize(e.size)} | Type: ${e.isBinary ? 'BINARY' : 'TEXT'}\n`; });
  log += `\n--- FAILED (${fail.length}) ---\n`;
  fail.forEach((e, i) => { log += `  ${i+1}. ${e.path}\n     Error: ${e.error || 'Unknown'}\n`; });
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
    if (handle) {
      let timer, sy;
      handle.ontouchstart = e => { sy = e.touches[0].clientY; timer = setTimeout(() => { dragIdx = i; item.classList.add('dragging'); if(navigator.vibrate)navigator.vibrate(50); }, 350); };
      handle.ontouchmove = e => { if(Math.abs(e.touches[0].clientY - sy) > 10) clearTimeout(timer); if(dragIdx !== null) { e.preventDefault(); const t = document.elementFromPoint(e.touches[0].clientX, e.touches[0].clientY); container.querySelectorAll('.file-item').forEach(el => el.classList.remove('drag-over')); t?.closest('.file-item')?.classList.add('drag-over'); } };
      handle.ontouchend = e => { clearTimeout(timer); if(dragIdx !== null) { const t = document.elementFromPoint(e.changedTouches[0].clientX, e.changedTouches[0].clientY); const drop = t?.closest('.file-item'); if(drop) onReorder(dragIdx, parseInt(drop.dataset.idx)); container.querySelectorAll('.file-item').forEach(el => { el.classList.remove('dragging'); el.classList.remove('drag-over'); }); dragIdx = null; } };
    }
  });
  container.querySelectorAll('.order-btn').forEach(btn => {
    btn.onclick = () => onReorder(parseInt(btn.dataset.idx), btn.dataset.move === 'up' ? parseInt(btn.dataset.idx) - 1 : parseInt(btn.dataset.idx) + 1);
  });
}

// Tab switching
document.querySelectorAll('.mode-tab').forEach(t => t.onclick = () => {
  document.querySelectorAll('.mode-tab,.panel').forEach(el => el.classList.remove('active'));
  t.classList.add('active'); document.getElementById('panel-' + t.dataset.mode).classList.add('active'); clearStatus();
});

// ===================== URL MODE =====================
function renderUrlList() {
  const el = document.getElementById('urlOrderList');
  const hasFailed = urlData.some(u => !u.ok);
  document.getElementById('retryFailedBtn').style.display = hasFailed ? 'inline-block' : 'none';
  
  el.innerHTML = urlData.map((u, i) => `
    <div class="file-item" data-idx="${i}">
      <div class="file-controls">
        <span class="drag-handle" title="Drag to reorder" draggable="true">⠿</span>
        <button class="order-btn" data-move="up" data-idx="${i}" ${i===0?'disabled':''} title="Move up">↑</button>
        <button class="order-btn" data-move="down" data-idx="${i}" ${i===urlData.length-1?'disabled':''} title="Move down">↓</button>
        <input type="checkbox" class="file-checkbox url-cb" data-idx="${i}" ${u.checked ? 'checked' : ''}>
      </div>
      <span class="file-path">${u.original}</span>
      <div class="file-meta"><span class="file-size">${fmtSize(u.size)}</span><span class="badge ${u.isBinary?'badge-bin': u.fromCache ? 'badge-cached' : 'badge-text'}">${u.isBinary?'BIN':u.fromCache?'CACHED':'TXT'}</span></div>
    </div>`).join('');
  enableDragSort(el, (from, to) => { const m = urlData.splice(from,1)[0]; urlData.splice(to,0,m); renderUrlList(); });
  el.querySelectorAll('.url-cb').forEach(cb => cb.onchange = () => { urlData[parseInt(cb.dataset.idx)].checked = cb.checked; });
}
function buildUrlMerge() {
  const mode = document.getElementById('urlBinaryMode').value;
  mergedText = ''; let ok = 0, fail = 0; const logEntries = [];
  urlData.filter(u=>u.checked).forEach(u => {
    if (!u.ok) { mergedText += `\n\n/* ===== ${u.original} ===== */\n/* FAILED: ${u.error} */\n`; fail++; logEntries.push({path:u.original,ok:false,size:u.size,error:u.error,isBinary:u.isBinary}); }
    else if (u.isBinary) { mergedText += binEntry(u.original,u.size,u.mime,u.content,mode); ok++; logEntries.push({path:u.original,ok:true,size:u.size,mime:u.mime,isBinary:true}); }
    else { mergedText += `\n\n/* ===== ${u.original} ===== */\n\n${u.content}`; ok++; logEntries.push({path:u.original,ok:true,size:u.size,mime:u.mime,isBinary:false}); }
  });
  preview.textContent = mergedText; document.getElementById('outputSize').textContent = fmtSize(new Blob([mergedText]).size);
  generateLog(logEntries, 'URL List');
  showStatus(`✅ ${ok} merged, ❌ ${fail} failed`, fail?'error':'success');
}
document.getElementById('mergeUrlsBtn').onclick = async () => {
  clearStatus();
  const inputs = document.getElementById('urls').value.split('\n').map(s=>s.trim()).filter(Boolean);
  if (!inputs.length) return showStatus('Enter URLs','error');
  const mode = document.getElementById('urlBinaryMode').value;
  
  // Build urlData, reusing cache for already-fetched URLs
  urlData = inputs.map(u => {
    const raw = toRaw(u);
    if (fetchCache.has(raw)) {
      const cached = fetchCache.get(raw);
      if (cached.ok) {
        return { original: u, raw, ...cached, fromCache: true, checked: true };
      }
    }
    return { original: u, raw, ok: false, isBinary: false, size: 0, mime: '', content: null, checked: true, fromCache: false };
  });
  
  // Count how many need fetching
  const needFetch = urlData.filter(u => !u.fromCache);
  
  if (needFetch.length === 0) {
    // All cached, just merge
    document.getElementById('urlListSection').style.display='block';
    renderUrlList(); buildUrlMerge();
    showStatus(`✅ All ${urlData.length} files from cache, merged instantly`,'success');
    return;
  }
  
  // Progress bar setup
  const progBar = document.getElementById('urlFetchProgress');
  const progFill = document.getElementById('urlFetchProgressFill');
  const progText = document.getElementById('urlFetchProgressText');
  progBar.style.display = 'block';
  progFill.style.width = '0%';
  
  preview.textContent='Loading…'; showStatus(`Fetching ${needFetch.length} new, ${urlData.length - needFetch.length} cached…`,'loading');
  
  let fetched = 0;
  for (let i=0;i<urlData.length;i++) {
    const u = urlData[i];
    if (u.fromCache) {
      // Already have it, skip
      continue;
    }
    
    const result = await fetchWithCache(u.raw, { original: u.original, mode });
    Object.assign(u, result);
    
    fetched++;
    progFill.style.width = `${(fetched / needFetch.length) * 100}%`;
    progText.textContent = `Fetching ${fetched} / ${needFetch.length}…`;
  }
  
  progBar.style.display = 'none';
  progText.textContent = '';
  
  document.getElementById('urlListSection').style.display='block';
  renderUrlList(); buildUrlMerge();
  const okc = urlData.filter(u=>u.ok).length;
  showStatus(`✅ ${okc}/${urlData.length} ready (${fetched} fetched, ${urlData.length - fetched} cached), ❌ ${urlData.length-okc} failed`,okc===urlData.length?'success':'error');
};

document.getElementById('retryFailedBtn').onclick = async () => {
  // Clear cache entries for failed files
  urlData.filter(u => !u.ok).forEach(u => fetchCache.delete(u.raw));
  // Re-run merge
  document.getElementById('mergeUrlsBtn').click();
};

document.getElementById('remixUrlBtn').onclick=buildUrlMerge;
document.getElementById('urlBinaryMode').onchange=()=>{if(urlData.length)buildUrlMerge();};

// ===================== REPO MODE =====================
function renderRepoList() {
  const el=document.getElementById('fileList');
  el.innerHTML=repoFiles.map((f,i)=>`
    <div class="file-item" data-idx="${i}">
      <div class="file-controls">
        <span class="drag-handle" title="Drag to reorder" draggable="true">⠿</span>
        <button class="order-btn" data-move="up" data-idx="${i}" ${i===0?'disabled':''}>↑</button>
        <button class="order-btn" data-move="down" data-idx="${i}" ${i===repoFiles.length-1?'disabled':''}>↓</button>
        <input type="checkbox" class="file-checkbox repo-cb" data-idx="${i}" ${f.checked?'checked':''}>
      </div>
      <span class="file-path">${f.path}</span>
      <div class="file-meta"><span class="file-size">${fmtSize(f.size)}</span><span class="badge ${f.isBinary?'badge-bin': f.fromCache ? 'badge-cached' : 'badge-text'}">${f.isBinary?'BIN':f.fromCache?'CACHED':'TXT'}</span></div>
    </div>`).join('');
  enableDragSort(el,(from,to)=>{const m=repoFiles.splice(from,1)[0];repoFiles.splice(to,0,m);renderRepoList();});
  el.querySelectorAll('.repo-cb').forEach(cb=>cb.onchange=()=>{repoFiles[parseInt(cb.dataset.idx)].checked=cb.checked;updateRepoCount();});
  updateRepoCount();
}
function updateRepoCount(){document.getElementById('repoFileCount').textContent=`${repoFiles.filter(f=>f.checked).length} selected`;}

document.getElementById('loadRepoBtn').onclick=async()=>{
  clearStatus();
  const input=document.getElementById('repoUrl').value.trim();
  if(!input)return showStatus('Enter repo URL','error');
  let owner,repo,ref=null;
  try{
    const url=new URL(input);
    const p=url.pathname.split('/').filter(Boolean);
    owner=p[0];repo=p[1].replace(/\.git$/,'');
    if(p[2]==='blob'&&p[3])ref=p[3];
    else if(p[2]==='tree'&&p[3])ref=p[3];
    else if(p[2]==='commit'&&p[3])ref=p[3];
  }catch(e){return showStatus('Invalid URL','error');}
  showStatus('Loading…','loading');
  try{
    const metaRes=await fetch(`https://api.github.com/repos/${owner}/${repo}`);
    const meta=await metaRes.json();
    if(!ref)ref=meta.default_branch;
    let archiveRef=ref;
    try{
      const commitRes=await fetch(`https://api.github.com/repos/${owner}/${repo}/commits/${encodeURIComponent(ref)}`);
      if(commitRes.ok){const cd=await commitRes.json();archiveRef=cd.sha;}
    }catch(_){}
    const treeRes=await fetch(`https://api.github.com/repos/${owner}/${repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`);
    const tree=await treeRes.json();
    if(tree.message)throw new Error(tree.message);
    const maxB=(parseInt(document.getElementById('maxKb').value)||500)*1024;
    const skipBin=document.getElementById('skipBinaries').checked;
    repoFiles=(tree.tree||[]).filter(n=>n.type==='blob'&&(n.size||0)<=maxB).map(n=>({path:n.path,raw:`https://raw.githubusercontent.com/${owner}/${repo}/${ref}/${encodeURI(n.path)}`,size:n.size,isBinary:isBin(n.path),checked:!isBin(n.path)||!skipBin,fromCache:false}));
    repoMeta={owner,repo,ref,archiveRef};
    document.getElementById('selectActions').style.display='flex';
    document.getElementById('repoSortControls').style.display='flex';
    document.getElementById('mergeRepoRow').style.display='block';
    renderRepoList();
    showStatus(`✅ ${repoFiles.length} files loaded (ref: ${archiveRef.substring(0,8)})`,'success');
  }catch(e){showStatus('❌ '+e.message,'error');}
};

document.getElementById('repoSortBy').onchange=e=>{const v=e.target.value;if(v==='custom')return;repoFiles.sort((a,b)=>v.includes('asc')?a.path.localeCompare(b.path):b.path.localeCompare(a.path));renderRepoList();};
document.getElementById('selAll').onclick=()=>{repoFiles.forEach(f=>f.checked=true);renderRepoList();};
document.getElementById('selNone').onclick=()=>{repoFiles.forEach(f=>f.checked=false);renderRepoList();};
document.getElementById('selText').onclick=()=>{repoFiles.forEach(f=>f.checked=!f.isBinary);renderRepoList();};
document.getElementById('selBin').onclick=()=>{repoFiles.forEach(f=>f.checked=true);renderRepoList();};

// --- Download Repo Zip (uses api.github.com zipball — exact match to working site) ---
document.getElementById('downloadZipBtn').onclick = () => {
  const input = document.getElementById('repoUrl').value.trim();
  if (!input) return showStatus('❌ Enter a repo URL first', 'error');
  
  let username, repository;
  try {
    const url = new URL(input);
    const p = url.pathname.split('/').filter(Boolean);
    username = p[0];
    repository = p[1].replace(/\.git$/, '');
  } catch(e) {
    return showStatus('❌ Invalid URL', 'error');
  }
  
  // Exact same logic as the working site
  downloadUserRepo(username, repository);
  showStatus('✅ Download started', 'success');
};

// --- Merge Repo (sequential with cache + progress) ---
document.getElementById('mergeRepoBtn').onclick=async()=>{
  const sel=repoFiles.filter(f=>f.checked);if(!sel.length)return showStatus('Select files','error');
  const mode=document.getElementById('repoBinaryMode').value;
  preview.textContent='Loading…';
  
  // Check cache for each selected file
  let needFetch = 0;
  sel.forEach(f => {
    if (fetchCache.has(f.raw)) {
      const cached = fetchCache.get(f.raw);
      if (cached.ok) {
        Object.assign(f, cached, { fromCache: true });
      } else {
        needFetch++;
        f.fromCache = false;
      }
    } else {
      needFetch++;
      f.fromCache = false;
    }
  });
  
  const cachedCount = sel.length - needFetch;
  if (needFetch === 0) {
    // All cached, just merge
    mergedText='';
    let ok=0,fail=0;const logEntries=[];
    for(const f of sel){
      if(f.isBinary){mergedText+=binEntry(f.path,f.size,mimeOf(f.path),f.content,mode);}
      else{mergedText+=`\n\n/* ===== ${f.path} ===== */\n\n${f.content}`;}
      ok++;logEntries.push({path:f.path,ok:true,size:f.size,mime:mimeOf(f.path),isBinary:f.isBinary});
    }
    preview.textContent=mergedText;document.getElementById('outputSize').textContent=fmtSize(new Blob([mergedText]).size);
    generateLog(logEntries,'GitHub Repo (per-file): '+document.getElementById('repoUrl').value);
    showStatus(`✅ All ${sel.length} files from cache, merged instantly`,'success');
    renderRepoList();
    return;
  }
  
  // Progress bar setup
  const progBar = document.getElementById('repoFetchProgress');
  const progFill = document.getElementById('repoFetchProgressFill');
  const progText = document.getElementById('repoFetchProgressText');
  progBar.style.display = 'block';
  progFill.style.width = '0%';
  progText.textContent = `Fetching ${needFetch} new, ${cachedCount} cached…`;
  
  showStatus(`Fetching ${needFetch} files (${cachedCount} cached)…`,'loading');
  mergedText='';
  let ok=0,fail=0;const logEntries=[];
  let fetched=0;
  for(let i=0; i<sel.length; i++){
    const f = sel[i];
    
    if (f.fromCache) {
      // Already have it
      if(f.isBinary){mergedText+=binEntry(f.path,f.size,mimeOf(f.path),f.content,mode);}
      else{mergedText+=`\n\n/* ===== ${f.path} ===== */\n\n${f.content}`;}
      ok++;logEntries.push({path:f.path,ok:true,size:f.size,mime:mimeOf(f.path),isBinary:f.isBinary});
      continue;
    }
    
    try{
      const result = await fetchWithCache(f.raw, { path: f.path, mode });
      Object.assign(f, result);
      if(f.isBinary){mergedText+=binEntry(f.path,f.size,mimeOf(f.path),f.content,mode);}
      else{mergedText+=`\n\n/* ===== ${f.path} ===== */\n\n${f.content}`;}
      ok++;logEntries.push({path:f.path,ok:true,size:f.size,mime:mimeOf(f.path),isBinary:f.isBinary});
    }catch(e){mergedText+=`\n\n/* ===== ${f.path} ===== */\n/* FAILED: ${e.message} */\n`;fail++;logEntries.push({path:f.path,ok:false,size:f.size,error:e.message,isBinary:f.isBinary});}
    
    fetched++;
    progFill.style.width = `${(fetched / needFetch) * 100}%`;
    progText.textContent = `Fetching ${fetched} / ${needFetch} — ${f.path.split('/').pop()}`;
  }
  progBar.style.display = 'none';
  progText.textContent = '';
  
  preview.textContent=mergedText;document.getElementById('outputSize').textContent=fmtSize(new Blob([mergedText]).size);
  generateLog(logEntries,'GitHub Repo (per-file): '+document.getElementById('repoUrl').value);
  showStatus(`✅ ${ok} merged (${fetched} fetched, ${cachedCount} cached), ❌ ${fail} failed`,fail?'error':'success');
  renderRepoList();
};

// ===================== LOCAL MODE (with ZIP support) =====================
const dz=document.getElementById('dropZone');let dc=0;
dz.ondragenter=e=>{e.preventDefault();dc++;dz.classList.add('dragover');};
dz.ondragover=e=>e.preventDefault();
dz.ondragleave=()=>{dc--;if(!dc)dz.classList.remove('dragover');};
dz.ondrop=async e=>{e.preventDefault();dc=0;dz.classList.remove('dragover');await handleLocalFiles([...e.dataTransfer.files]);};
document.getElementById('fileInput').onchange=async e=>{await handleLocalFiles([...e.target.files]);e.target.value='';};

async function handleLocalFiles(files) {
  for (const f of files) {
    if (f.name.toLowerCase().endsWith('.zip')) {
      await extractZipAndAdd(f);
    } else {
      if (!localFiles.some(x => x.name===f.name && x.size===f.size)) {
        localFiles.push({ file: f, name: f.name, size: f.size, isBinary: isBin(f.name), checked: !isBin(f.name) });
      }
    }
  }
  renderLocal();
}

async function extractZipAndAdd(zipFile) {
  try {
    const JSZip = await loadJSZip();  // <-- lazy loaded only here
    const progressBar = document.getElementById('zipExtractProgress');
    const progressFill = document.getElementById('zipExtractProgressFill');
    progressBar.style.display = 'block'; progressFill.style.width = '10%';
    showStatus(`📦 Extracting ${zipFile.name}…`, 'loading');
    const zipBuf = await zipFile.arrayBuffer();
    progressFill.style.width = '30%';
    const zip = await JSZip.loadAsync(zipBuf);
    const entries = Object.keys(zip.files).filter(p => !zip.files[p].dir);
    let rootPrefix = '';
    if (entries.length > 0) { const si = entries[0].indexOf('/'); if (si > 0) rootPrefix = entries[0].substring(0, si + 1); }
    let added = 0, skipped = 0;
    for (let i = 0; i < entries.length; i++) {
      const fullPath = entries[i];
      const relPath = fullPath.startsWith(rootPrefix) ? fullPath.substring(rootPrefix.length) : fullPath;
      if (!relPath) { skipped++; continue; }
      try {
        const entry = zip.files[fullPath];
        const buf = await entry.async('arraybuffer');
        if (buf.byteLength > MAX_EXTRACT_SIZE) { skipped++; continue; }
        const blob = new Blob([buf], { type: mimeOf(relPath) });
        const file = new File([blob], relPath, { lastModified: Date.now() });
        if (!localFiles.some(x => x.name === relPath)) {
          localFiles.push({ file, name: relPath, size: buf.byteLength, isBinary: isBin(relPath), checked: !isBin(relPath) });
          added++;
        }
      } catch(_) { skipped++; }
      progressFill.style.width = `${30 + Math.round((i+1)/entries.length*65)}%`;
    }
    progressBar.style.display = 'none';
    showStatus(`✅ Zip extracted: ${added} files added${skipped ? `, ${skipped} skipped` : ''}`, 'success');
  } catch(e) {
    document.getElementById('zipExtractProgress').style.display = 'none';
    showStatus('❌ Zip extraction failed: ' + e.message, 'error');
  }
}

function renderLocal() {
  if(!localFiles.length){document.getElementById('localSortControls').style.display='none';document.getElementById('localSelectActions').style.display='none';document.getElementById('mergeLocalRow').style.display='none';document.getElementById('localFileList').innerHTML='';return;}
  document.getElementById('localSortControls').style.display='flex';document.getElementById('localSelectActions').style.display='flex';document.getElementById('mergeLocalRow').style.display='block';
  const el=document.getElementById('localFileList');
  el.innerHTML=localFiles.map((f,i)=>`
    <div class="file-item" data-idx="${i}">
      <div class="file-controls">
        <span class="drag-handle" title="Drag to reorder" draggable="true">⠿</span>
        <button class="order-btn" data-move="up" data-idx="${i}" ${i===0?'disabled':''}>↑</button>
        <button class="order-btn" data-move="down" data-idx="${i}" ${i===localFiles.length-1?'disabled':''}>↓</button>
        <input type="checkbox" class="file-checkbox local-cb" data-idx="${i}" ${f.checked?'checked':''}>
      </div>
      <span class="file-path">${f.name}</span>
      <div class="file-meta"><span class="file-size">${fmtSize(f.size)}</span><span class="badge ${f.isBinary?'badge-bin':'badge-text'}">${f.isBinary?'BIN':'TXT'}</span><button class="remove-btn" data-idx="${i}">✕</button></div>
    </div>`).join('');
  enableDragSort(el,(from,to)=>{const m=localFiles.splice(from,1)[0];localFiles.splice(to,0,m);renderLocal();});
  el.querySelectorAll('.local-cb').forEach(cb=>cb.onchange=()=>{localFiles[parseInt(cb.dataset.idx)].checked=cb.checked;updateLocalCount();});
  el.querySelectorAll('.remove-btn').forEach(btn=>btn.onclick=()=>{localFiles.splice(parseInt(btn.dataset.idx),1);renderLocal();});
  updateLocalCount();
}
function updateLocalCount(){document.getElementById('localFileCount').textContent=`${localFiles.filter(f=>f.checked).length}/${localFiles.length}`;document.getElementById('localMergeCount').textContent=`${localFiles.filter(f=>f.checked).length} selected`;}
document.getElementById('localSortBy').onchange=e=>{const v=e.target.value;if(v==='custom')return;localFiles.sort((a,b)=>v.includes('asc')?a.name.localeCompare(b.name):b.name.localeCompare(a.name));renderLocal();};
document.getElementById('localSelAll').onclick=()=>{localFiles.forEach(f=>f.checked=true);renderLocal();};
document.getElementById('localSelNone').onclick=()=>{localFiles.forEach(f=>f.checked=false);renderLocal();};
document.getElementById('localSelText').onclick=()=>{localFiles.forEach(f=>f.checked=!f.isBinary);renderLocal();};
document.getElementById('localSelBin').onclick=()=>{localFiles.forEach(f=>f.checked=true);renderLocal();};
document.getElementById('localClearAll').onclick=()=>{localFiles=[];renderLocal();};

document.getElementById('mergeLocalBtn').onclick=async()=>{
  const sel=localFiles.filter(f=>f.checked);if(!sel.length)return showStatus('Select files','error');
  const mode=document.getElementById('localBinaryMode').value;
  preview.textContent='Reading…';showStatus(`Reading ${sel.length}…`,'loading');mergedText='';
  let ok=0,fail=0;const logEntries=[];
  for(const f of sel){
    try{
      if(f.isBinary){
        if(mode==='skip'){mergedText+=`\n\n/* ===== ${f.name} — SKIPPED ===== */\n`;ok++;logEntries.push({path:f.name,ok:true,size:f.size,isBinary:true});}
        else if(mode==='stub'){mergedText+=`\n\n/* ===== ${f.name} (BINARY — skipped, ${fmtSize(f.size)}) ===== */\n/* [Not included] */\n`;ok++;logEntries.push({path:f.name,ok:true,size:f.size,isBinary:true});}
        else{const b64=await new Promise(r=>{const rd=new FileReader();rd.onload=()=>r(rd.result.split(',')[1]);rd.readAsDataURL(f.file);});mergedText+=`\n\n/* ===== ${f.name} (BINARY, base64, ${fmtSize(f.size)}) ===== */\n${wrapB64(b64)}\n`;ok++;logEntries.push({path:f.name,ok:true,size:f.size,mime:mimeOf(f.name),isBinary:true});}
      }else{
        const text=await f.file.text();
        mergedText+=`\n\n/* ===== ${f.name} ===== */\n\n${text}`;
        ok++;logEntries.push({path:f.name,ok:true,size:f.size,mime:mimeOf(f.name),isBinary:false});
      }
    }catch(e){mergedText+=`\n\n/* ===== ${f.name} ===== */\n/* FAILED: ${e.message} */\n`;fail++;logEntries.push({path:f.name,ok:false,size:f.size,error:e.message,isBinary:f.isBinary});}
  }
  preview.textContent=mergedText;document.getElementById('outputSize').textContent=fmtSize(new Blob([mergedText]).size);
  generateLog(logEntries,'Local Files / Zip Extract');
  showStatus(`✅ ${ok} merged, ❌ ${fail} failed`,fail?'error':'success');
};

// ===================== COPY / DOWNLOAD / LOG =====================
document.getElementById('copyBtn').onclick=()=>copyToClipboard(mergedText);
document.getElementById('downloadBtn').onclick=()=>{
  if(!mergedText)return;
  const blob = new Blob([mergedText], { type: 'text/plain' });
  saveAs(blob, document.getElementById('filename').value || 'merged.txt');
};
document.getElementById('saveLogBtn').onclick=()=>{
  if(!currentLog)return;
  const blob = new Blob([currentLog], { type: 'text/plain' });
  saveAs(blob, `merge-log-${new Date().toISOString().slice(0,19).replace(/[:T]/g,'-')}.txt`);
};