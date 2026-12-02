/* ===== repo-mode.js ===== */
function renderRepoList() {
  const el = document.getElementById('fileList');
  el.innerHTML = repoFiles.map((f, i) => {
    const displayBin = getDisplayBinary(f);
    const isOverridden = f.overrideBinary !== undefined;
    return `
<div class="file-item" data-idx="${i}">
<div class="file-controls">
<span class="drag-handle" title="Drag to reorder" draggable="true">⠿</span>
<button class="order-btn" data-move="up" data-idx="${i}" ${i === 0 ? 'disabled' : ''}>↑</button>
<button class="order-btn" data-move="down" data-idx="${i}" ${i === repoFiles.length - 1 ? 'disabled' : ''}>↓</button>
<input type="checkbox" class="file-checkbox repo-cb" data-idx="${i}" ${f.checked ? 'checked' : ''}>
</div>
<span class="file-path">${f.path}</span>
<div class="file-meta">
<span class="file-size">${fmtSize(f.size)}</span>
<span class="badge ${displayBin ? 'badge-bin' : f.fromCache ? 'badge-cached' : 'badge-text'} ${isOverridden ? 'overridden' : ''}" title="Click to toggle TXT/BIN" onclick="toggleBinaryOverride('repo',${i})">${displayBin ? 'BIN' : 'TXT'}${isOverridden ? '★' : ''}</span>
</div>
</div>`;
  }).join('');
  enableDragSort(el, (from, to) => { const m = repoFiles.splice(from, 1)[0]; repoFiles.splice(to, 0, m); renderRepoList(); });
  el.querySelectorAll('.repo-cb').forEach(cb => cb.onchange = () => { repoFiles[parseInt(cb.dataset.idx)].checked = cb.checked; updateRepoCount(); });
  updateRepoCount();
}

function updateRepoCount() { document.getElementById('repoFileCount').textContent = `${repoFiles.filter(f => f.checked).length} selected`; }

document.getElementById('loadRepoBtn').onclick = async () => {
  clearStatus();
  const input = document.getElementById('repoUrl').value.trim();
  if (!input) return showStatus('Enter repo URL', 'error');
  const parsed = parseGitHubUrl(input);
  if (!parsed) return showStatus('Invalid GitHub URL', 'error');
  const { owner, repo, ref: refFromUrl, isCommit } = parsed;
  showStatus('Loading…', 'loading');
  try {
    const { ref, archiveRef } = await resolveArchiveRef(owner, repo, refFromUrl, isCommit);
    repoMeta = { owner, repo, ref, archiveRef };
    const treeRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`);
    if (!treeRes.ok) throw new Error(`Tree API ${treeRes.status}`);
    const tree = await treeRes.json();
    if (tree.message) throw new Error(tree.message);
    const maxB = (parseInt(document.getElementById('maxKb').value) || 500) * 1024;
    const skipBin = document.getElementById('skipBinaries').checked;
    repoFiles = (tree.tree || []).filter(n => n.type === 'blob' && (n.size || 0) <= maxB).map(n => ({
      path: n.path, raw: `https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(ref)}/${encodeURI(n.path)}`,
      size: n.size, isBinary: isBin(n.path), checked: !isBin(n.path) || !skipBin, fromCache: false, overrideBinary: undefined
    }));
    document.getElementById('selectActions').style.display = 'flex';
    document.getElementById('repoSortControls').style.display = 'flex';
    document.getElementById('mergeRepoRow').style.display = 'block';
    renderRepoList();
    showStatus(`✅ ${repoFiles.length} files loaded (ref: ${ref})`, 'success');
  } catch (e) { showStatus('❌ ' + e.message, 'error'); }
};

document.getElementById('repoSortBy').onchange = e => {
  sortFileList(repoFiles, e.target.value, 'path');
  renderRepoList();
};

document.getElementById('selAll').onclick = () => { repoFiles.forEach(f => f.checked = true); renderRepoList(); };
document.getElementById('selNone').onclick = () => { repoFiles.forEach(f => f.checked = false); renderRepoList(); };
document.getElementById('selText').onclick = () => { repoFiles.forEach(f => f.checked = !getDisplayBinary(f)); renderRepoList(); };
document.getElementById('selBin').onclick = () => { repoFiles.forEach(f => f.checked = true); renderRepoList(); };

document.getElementById('downloadZipBtn').onclick = async () => {
  const input = document.getElementById('repoUrl').value.trim();
  if (!input) return showStatus('❌ Enter a repo URL first', 'error');
  if (repoMeta.owner && repoMeta.repo && repoMeta.archiveRef) {
    downloadUserRepo(repoMeta.owner, repoMeta.repo, repoMeta.archiveRef);
    showStatus(`✅ Downloading zip for ref: ${repoMeta.ref}`, 'success');
    return;
  }
  const parsed = parseGitHubUrl(input);
  if (!parsed) return showStatus('❌ Invalid GitHub URL', 'error');
  showStatus('🔍 Resolving ref…', 'loading');
  try {
    const { ref, archiveRef } = await resolveArchiveRef(parsed.owner, parsed.repo, parsed.ref, parsed.isCommit);
    clearStatus();
    downloadUserRepo(parsed.owner, parsed.repo, archiveRef);
    showStatus(`✅ Downloading zip for ref: ${ref}`, 'success');
  } catch (e) { showStatus('❌ ' + e.message, 'error'); }
};

document.getElementById('mergeRepoBtn').onclick = async () => {
  const sel = repoFiles.filter(f => f.checked);
  if (!sel.length) return showStatus('Select files', 'error');
  const mode = document.getElementById('repoBinaryMode').value;
  const sep = getSeparatorMode();
  preview.textContent = 'Loading…';
  let needFetch = 0;
  sel.forEach(f => {
    if (fetchCache.has(f.raw)) { const cached = fetchCache.get(f.raw); if (cached.ok) Object.assign(f, cached, { fromCache: true }); else needFetch++; }
    else needFetch++;
  });
  const appendFile = (f) => {
    const displayBin = getDisplayBinary(f);
    if (sep === 'headers') {
      if (displayBin) mergedText += binEntry(f.path, f.size, mimeOf(f.path), f.content, mode);
      else mergedText += `\n\n/* ===== ${f.path} ===== */\n\n${f.content}`;
    } else if (sep === 'custom') {
      if (displayBin && mode === 'base64') mergedText += getCustomSeparator(f.path) + (f.content || '');
      else if (!displayBin) mergedText += getCustomSeparator(f.path) + (f.content || '');
    } else if (sep === 'newline') {
      if (displayBin && mode === 'base64') mergedText += '\n' + (f.content || '');
      else if (!displayBin) mergedText += '\n' + (f.content || '');
    } else {
      if (displayBin && mode === 'base64') mergedText += f.content || '';
      else if (!displayBin) mergedText += f.content || '';
    }
  };
  if (needFetch === 0) {
    mergedText = ''; let ok = 0; const logEntries = [];
    for (const f of sel) { appendFile(f); ok++; logEntries.push({ path: f.path, ok: true, size: f.size, mime: mimeOf(f.path), isBinary: getDisplayBinary(f) }); }
    preview.textContent = mergedText;
    document.getElementById('outputSize').textContent = fmtSize(new Blob([mergedText]).size);
    generateLog(logEntries, `GitHub Repo: ${repoMeta.owner}/${repoMeta.repo}${repoMeta.ref ? ` (${repoMeta.ref})` : ''}`);
    showStatus(`✅ All ${sel.length} files from cache, merged instantly`, 'success');
    renderRepoList(); document.getElementById('mergeRepoBtn').dataset.merged = 'true'; return;
  }
  const progBar = document.getElementById('repoFetchProgress'), progFill = document.getElementById('repoFetchProgressFill'), progText = document.getElementById('repoFetchProgressText');
  progBar.style.display = 'block'; progFill.style.width = '0%'; showStatus(`Fetching ${needFetch} files…`, 'loading');
  mergedText = ''; let ok = 0, fail = 0; const logEntries = []; let fetched = 0;
  for (let i = 0; i < sel.length; i++) {
    const f = sel[i];
    if (f.fromCache) { appendFile(f); ok++; logEntries.push({ path: f.path, ok: true, size: f.size, mime: mimeOf(f.path), isBinary: getDisplayBinary(f) }); continue; }
    try {
      Object.assign(f, await fetchWithCache(f.raw, { path: f.path, mode, forceText: f.overrideBinary === false, forceBinary: f.overrideBinary === true }));
      appendFile(f); ok++; logEntries.push({ path: f.path, ok: true, size: f.size, mime: mimeOf(f.path), isBinary: getDisplayBinary(f) });
    } catch (e) {
      if (sep === 'headers') mergedText += `\n\n/* ===== ${f.path} ===== */\n/* FAILED: ${e.message} */\n`;
      else if (sep === 'custom') mergedText += getCustomSeparator(f.path) + `[FAILED: ${e.message}]\n`;
      else if (sep === 'newline') mergedText += `\n[FAILED: ${e.message}]`;
      else mergedText += `[FAILED: ${e.message}]`;
      fail++; logEntries.push({ path: f.path, ok: false, size: f.size, error: e.message, isBinary: getDisplayBinary(f) });
    }
    fetched++; progFill.style.width = `${(fetched / needFetch) * 100}%`; progText.textContent = `Fetching ${fetched} / ${needFetch} — ${f.path.split('/').pop()}`;
  }
  progBar.style.display = 'none'; progText.textContent = '';
  preview.textContent = mergedText;
  document.getElementById('outputSize').textContent = fmtSize(new Blob([mergedText]).size);
  generateLog(logEntries, `GitHub Repo: ${repoMeta.owner}/${repoMeta.repo}${repoMeta.ref ? ` (${repoMeta.ref})` : ''}`);
  showStatus(`✅ ${ok} merged (${fetched} fetched, ${sel.length - fetched} cached), ❌ ${fail} failed`, fail ? 'error' : 'success');
  renderRepoList(); document.getElementById('mergeRepoBtn').dataset.merged = 'true';
};

window._remergeRepo = () => { if (repoFiles.length && document.getElementById('mergeRepoBtn').dataset.merged) document.getElementById('mergeRepoBtn').click(); };