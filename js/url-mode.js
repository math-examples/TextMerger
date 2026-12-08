/* ===== url-mode.js ===== */
function renderUrlList() {
  const el = document.getElementById('urlOrderList');
  const hasFailed = urlData.some(u => !u.ok);
  document.getElementById('retryFailedBtn').style.display = hasFailed ? 'inline-block' : 'none';
  el.innerHTML = urlData.map((u, i) => {
    const displayBin = getDisplayBinary(u);
    const isOverridden = u.overrideBinary !== undefined;
    return `
<div class="file-item" data-idx="${i}">
<div class="file-controls">
<span class="drag-handle" title="Drag to reorder" draggable="true">⠿</span>
<button class="order-btn" data-move="up" data-idx="${i}" ${i === 0 ? 'disabled' : ''}>↑</button>
<button class="order-btn" data-move="down" data-idx="${i}" ${i === urlData.length - 1 ? 'disabled' : ''}>↓</button>
<input type="checkbox" class="file-checkbox url-cb" data-idx="${i}" ${u.checked ? 'checked' : ''}>
</div>
<span class="file-path">${u.original}</span>
<div class="file-meta">
<span class="file-size">${fmtSize(u.size)}</span>
<span class="badge ${displayBin ? 'badge-bin' : u.fromCache ? 'badge-cached' : 'badge-text'} ${isOverridden ? 'overridden' : ''}" title="Click to toggle TXT/BIN" onclick="toggleBinaryOverride('url',${i})">${displayBin ? 'BIN' : 'TXT'}${isOverridden ? '★' : ''}</span>
</div>
</div>`;
  }).join('');
  enableDragSort(el, (from, to) => { const m = urlData.splice(from, 1)[0]; urlData.splice(to, 0, m); renderUrlList(); });
  el.querySelectorAll('.url-cb').forEach(cb => cb.onchange = () => { urlData[parseInt(cb.dataset.idx)].checked = cb.checked; });
}

function buildUrlMerge() {
  const mode = document.getElementById('urlBinaryMode').value;
  const sep = getSeparatorMode();
  mergedText = ''; let ok = 0, fail = 0; const logEntries = [];
  urlData.filter(u => u.checked).forEach(u => {
    const displayBin = getDisplayBinary(u);
    if (!u.ok) {
      if (sep === 'headers') mergedText += `\n\n/* ===== ${u.original} ===== */\n/* FAILED: ${u.error} */\n`;
      else if (sep === 'custom') mergedText += getCustomSeparator(u.original) + `[FAILED: ${u.error}]\n`;
      else if (sep === 'newline') mergedText += `\n[FAILED: ${u.error}]`;
      else mergedText += `[FAILED: ${u.error}]`;
      fail++;
      logEntries.push({ path: u.original, ok: false, size: u.size, error: u.error, isBinary: displayBin });
    } else if (displayBin) {
      if (sep === 'headers') mergedText += binEntry(u.original, u.size, u.mime, u.content, mode);
      else if (sep === 'custom' && mode === 'base64') mergedText += getCustomSeparator(u.original) + (u.content || '');
      else if (sep === 'newline' && mode === 'base64') mergedText += '\n' + (u.content || '');
      else if (sep === 'none' && mode === 'base64') mergedText += u.content || '';
      ok++;
      logEntries.push({ path: u.original, ok: true, size: u.size, mime: u.mime, isBinary: true });
    } else {
      if (sep === 'headers') mergedText += `\n\n/* ===== ${u.original} ===== */\n\n${u.content}`;
      else if (sep === 'custom') mergedText += getCustomSeparator(u.original) + (u.content || '');
      else if (sep === 'newline') mergedText += '\n' + (u.content || '');
      else mergedText += u.content || '';
      ok++;
      logEntries.push({ path: u.original, ok: true, size: u.size, mime: u.mime, isBinary: false });
    }
  });
  preview.textContent = mergedText;
  document.getElementById('outputSize').textContent = fmtSize(new Blob([mergedText]).size);
  generateLog(logEntries, 'URL List');
  showStatus(t('status.merged', { ok, fail }), fail ? 'error' : 'success');
}

document.getElementById('mergeUrlsBtn').onclick = async () => {
  clearStatus();
  const inputs = document.getElementById('urls').value.split('\n').map(s => s.trim()).filter(Boolean);
  if (!inputs.length) return showStatus(t('status.enterUrls'), 'error');
  const mode = document.getElementById('urlBinaryMode').value;
  urlData = inputs.map(u => {
    const raw = toRaw(u);
    if (fetchCache.has(raw)) { const cached = fetchCache.get(raw); if (cached.ok) return { original: u, raw, ...cached, fromCache: true, checked: true, overrideBinary: undefined }; }
    return { original: u, raw, ok: false, isBinary: false, size: 0, mime: '', content: null, checked: true, fromCache: false, overrideBinary: undefined };
  });
  const needFetch = urlData.filter(u => !u.fromCache);
  if (needFetch.length === 0) { document.getElementById('urlListSection').style.display = 'block'; renderUrlList(); buildUrlMerge(); showStatus(t('status.allCached', { count: urlData.length }), 'success'); return; }
  const progBar = document.getElementById('urlFetchProgress'), progFill = document.getElementById('urlFetchProgressFill'), progText = document.getElementById('urlFetchProgressText');
  progBar.style.display = 'block'; progFill.style.width = '0%'; preview.textContent = 'Loading…';
  showStatus(t('status.fetchingMixed', { new: needFetch.length, cached: urlData.length - needFetch.length }), 'loading');
  let fetched = 0;
  for (let i = 0; i < urlData.length; i++) {
    const u = urlData[i]; if (u.fromCache) continue;
    Object.assign(u, await fetchWithCache(u.raw, { original: u.original, mode, forceText: u.overrideBinary === false, forceBinary: u.overrideBinary === true }));
    fetched++; progFill.style.width = `${(fetched / needFetch.length) * 100}%`; progText.textContent = t('status.fetchProgress', { done: fetched, total: needFetch.length });
  }
  progBar.style.display = 'none'; progText.textContent = '';
  document.getElementById('urlListSection').style.display = 'block'; renderUrlList(); buildUrlMerge();
  const okc = urlData.filter(u => u.ok).length;
  showStatus(t('status.merged', { ok: okc, fail: urlData.length - okc }), okc === urlData.length ? 'success' : 'error');
};

document.getElementById('retryFailedBtn').onclick = async () => {
    clearStatus();
    const mode = document.getElementById('urlBinaryMode').value;
    const failed = urlData.filter(u => !u.ok);
    if (!failed.length) return;
    const progBar = document.getElementById('urlFetchProgress'), progFill = document.getElementById('urlFetchProgressFill'), progText = document.getElementById('urlFetchProgressText');
    progBar.style.display = 'block'; progFill.style.width = '0%';
    showStatus(t('status.fetching', { count: failed.length }), 'loading');
    let fetched = 0;
    for (let i = 0; i < urlData.length; i++) {
        const u = urlData[i];
        if (u.ok) continue;
        fetchCache.delete(u.raw);
        Object.assign(u, await fetchWithCache(u.raw, {
            original: u.original,
            mode,
            forceText: u.overrideBinary === false,
            forceBinary: u.overrideBinary === true
        }));
        fetched++;
        progFill.style.width = `${(fetched / failed.length) * 100}%`;
        progText.textContent = t('status.fetchProgress', { done: fetched, total: failed.length });
    }
    progBar.style.display = 'none'; progText.textContent = '';
    renderUrlList();
    buildUrlMerge();
    const okc = urlData.filter(u => u.ok).length;
    showStatus(t('status.merged', { ok: okc, fail: urlData.length - okc }), okc === urlData.length ? 'success' : 'error');
};
document.getElementById('remixUrlBtn').onclick = buildUrlMerge;
document.getElementById('urlBinaryMode').onchange = () => { if (urlData.length) buildUrlMerge(); };