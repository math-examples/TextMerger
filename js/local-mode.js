/* ===== local-mode.js ===== */
const dz = document.getElementById('dropZone'); let dc = 0; let lastZipName = '';
dz.ondragenter = e => { e.preventDefault(); dc++; dz.classList.add('dragover'); };
dz.ondragover = e => e.preventDefault();
dz.ondragleave = () => { dc--; if (!dc) dz.classList.remove('dragover'); };
dz.ondrop = async e => { e.preventDefault(); dc = 0; dz.classList.remove('dragover'); await handleLocalFiles([...e.dataTransfer.files]); };
document.getElementById('fileInput').onchange = async e => { await handleLocalFiles([...e.target.files]); e.target.value = ''; };

async function handleLocalFiles(files) {
  for (const f of files) {
    if (f.name.toLowerCase().endsWith('.zip')) await extractZipAndAdd(f);
    else if (!localFiles.some(x => x.name === f.name && x.size === f.size))
      localFiles.push({ file: f, name: f.name, size: f.size, isBinary: isBin(f.name), checked: !isBin(f.name), overrideBinary: undefined });
  }
  renderLocal();
}

async function extractZipAndAdd(zipFile) {
  if (document.getElementById('clearBeforeZip')?.checked) localFiles = [];
  try {
    const JSZip = await loadJSZip();
    const pb = document.getElementById('zipExtractProgress'), pf = document.getElementById('zipExtractProgressFill');
    pb.style.display = 'block'; pf.style.width = '10%'; showStatus(t('status.extracting', { name: zipFile.name }), 'loading');
    lastZipName = zipFile.name;
    const zipBuf = await zipFile.arrayBuffer();
    pf.style.width = '30%';
    const zip = await JSZip.loadAsync(zipBuf);
    const entries = Object.keys(zip.files).filter(p => !zip.files[p].dir);
    let rootPrefix = '';
    if (entries.length) { const si = entries[0].indexOf('/'); if (si > 0) rootPrefix = entries[0].substring(0, si + 1); }
    let added = 0, skipped = 0;
    for (let i = 0; i < entries.length; i++) {
      const full = entries[i], rel = full.startsWith(rootPrefix) ? full.substring(rootPrefix.length) : full;
      if (!rel) { skipped++; continue; }
      try {
        const buf = await zip.files[full].async('arraybuffer');
        if (buf.byteLength > MAX_EXTRACT_SIZE) { skipped++; continue; }
        const blob = new Blob([buf], { type: mimeOf(rel) });
        const file = new File([blob], rel, { lastModified: Date.now() });
        if (!localFiles.some(x => x.name === rel)) localFiles.push({ file, name: rel, size: buf.byteLength, isBinary: isBin(rel), checked: !isBin(rel), overrideBinary: undefined });
        added++;
      } catch (_) { skipped++; }
      pf.style.width = `${30 + Math.round((i + 1) / entries.length * 65)}%`;
    }
    pb.style.display = 'none'; showStatus(t('status.zipExtracted', { added, skipped: skipped ? `, ${skipped} skipped` : '' }), 'success');
  } catch (e) { document.getElementById('zipExtractProgress').style.display = 'none'; showStatus(t('status.zipFailed', { error: e.message }), 'error'); }
}

function renderLocal() {
  if (!localFiles.length) { document.getElementById('localSortControls').style.display = 'none'; document.getElementById('localSelectActions').style.display = 'none'; document.getElementById('mergeLocalRow').style.display = 'none'; document.getElementById('localFileList').innerHTML = ''; return; }
  document.getElementById('localSortControls').style.display = 'flex'; document.getElementById('localSelectActions').style.display = 'flex'; document.getElementById('mergeLocalRow').style.display = 'block';
  const el = document.getElementById('localFileList');
  el.innerHTML = localFiles.map((f, i) => {
    const displayBin = getDisplayBinary(f);
    const isOverridden = f.overrideBinary !== undefined;
    return `
<div class="file-item" data-idx="${i}">
<div class="file-controls">
<span class="drag-handle" title="Drag to reorder" draggable="true">⠿</span>
<button class="order-btn" data-move="up" data-idx="${i}" ${i === 0 ? 'disabled' : ''}>↑</button>
<button class="order-btn" data-move="down" data-idx="${i}" ${i === localFiles.length - 1 ? 'disabled' : ''}>↓</button>
<input type="checkbox" class="file-checkbox local-cb" data-idx="${i}" ${f.checked ? 'checked' : ''}>
</div>
<span class="file-path">${f.name}</span>
<div class="file-meta">
<span class="file-size">${fmtSize(f.size)}</span>
<span class="badge ${displayBin ? 'badge-bin' : 'badge-text'} ${isOverridden ? 'overridden' : ''}" title="Click to toggle TXT/BIN" onclick="toggleBinaryOverride('local',${i})">${displayBin ? 'BIN' : 'TXT'}${isOverridden ? '★' : ''}</span>
<button class="remove-btn" data-idx="${i}">✕</button>
</div>
</div>`;
  }).join('');
  enableDragSort(el, (from, to) => { const m = localFiles.splice(from, 1)[0]; localFiles.splice(to, 0, m); renderLocal(); });
  el.querySelectorAll('.local-cb').forEach(cb => cb.onchange = () => { localFiles[parseInt(cb.dataset.idx)].checked = cb.checked; updateLocalCount(); });
  el.querySelectorAll('.remove-btn').forEach(btn => btn.onclick = () => { localFiles.splice(parseInt(btn.dataset.idx), 1); renderLocal(); });
  updateLocalCount();
}

function updateLocalCount() { const c = localFiles.filter(f => f.checked).length; document.getElementById('localFileCount').textContent = `${c}/${localFiles.length}`; document.getElementById('localMergeCount').textContent = `${c} selected`; }

document.getElementById('localSortBy').onchange = e => {
  sortFileList(localFiles, e.target.value, 'name');
  renderLocal();
};

document.getElementById('localSelAll').onclick = () => { localFiles.forEach(f => f.checked = true); renderLocal(); };
document.getElementById('localSelNone').onclick = () => { localFiles.forEach(f => f.checked = false); renderLocal(); };
document.getElementById('localSelText').onclick = () => { localFiles.forEach(f => f.checked = !getDisplayBinary(f)); renderLocal(); };
document.getElementById('localSelBin').onclick = () => { localFiles.forEach(f => f.checked = true); renderLocal(); };
document.getElementById('localClearAll').onclick = () => { localFiles = []; renderLocal(); };

document.getElementById('mergeLocalBtn').onclick = async () => {
  const sel = localFiles.filter(f => f.checked);
  if (!sel.length) return showStatus(t('status.selectFiles'), 'error');
  const mode = document.getElementById('localBinaryMode').value;
  const sep = getSeparatorMode();
  preview.textContent = 'Reading…'; showStatus(t('status.reading', { count: sel.length }), 'loading');
  mergedText = ''; let ok = 0, fail = 0; const logEntries = [];
  for (const f of sel) {
    const displayBin = getDisplayBinary(f);
    try {
      if (displayBin) {
        if (sep === 'headers') {
          if (mode === 'skip') mergedText += `\n\n/* ===== ${f.name} — SKIPPED ===== */\n`;
          else if (mode === 'stub') mergedText += `\n\n/* ===== ${f.name} (BINARY — skipped, ${fmtSize(f.size)}) ===== */\n/* [Not included] */\n`;
          else { const b64 = await new Promise(r => { const rd = new FileReader(); rd.onload = () => r(rd.result.split(',')[1]); rd.readAsDataURL(f.file); }); mergedText += `\n\n/* ===== ${f.name} (BINARY, base64, ${fmtSize(f.size)}) ===== */\n${wrapB64(b64)}\n`; }
        } else if (sep === 'custom' && mode === 'base64') {
          const b64 = await new Promise(r => { const rd = new FileReader(); rd.onload = () => r(rd.result.split(',')[1]); rd.readAsDataURL(f.file); });
          mergedText += getCustomSeparator(f.name) + b64;
        } else if (sep === 'newline' && mode === 'base64') {
          const b64 = await new Promise(r => { const rd = new FileReader(); rd.onload = () => r(rd.result.split(',')[1]); rd.readAsDataURL(f.file); });
          mergedText += '\n' + b64;
        } else if (sep === 'none' && mode === 'base64') {
          const b64 = await new Promise(r => { const rd = new FileReader(); rd.onload = () => r(rd.result.split(',')[1]); rd.readAsDataURL(f.file); });
          mergedText += b64;
        }
        ok++; logEntries.push({ path: f.name, ok: true, size: f.size, isBinary: true });
      } else {
        const text = await f.file.text();
        if (sep === 'headers') mergedText += `\n\n/* ===== ${f.name} ===== */\n\n${text}`;
        else if (sep === 'custom') mergedText += getCustomSeparator(f.name) + text;
        else if (sep === 'newline') mergedText += '\n' + text;
        else mergedText += text;
        ok++; logEntries.push({ path: f.name, ok: true, size: f.size, mime: mimeOf(f.name), isBinary: false });
      }
    } catch (e) {
      if (sep === 'headers') mergedText += `\n\n/* ===== ${f.name} ===== */\n/* FAILED: ${e.message} */\n`;
      else if (sep === 'custom') mergedText += getCustomSeparator(f.name) + `[FAILED: ${e.message}]\n`;
      else if (sep === 'newline') mergedText += `\n[FAILED: ${e.message}]`;
      else mergedText += `[FAILED: ${e.message}]`;
      fail++; logEntries.push({ path: f.name, ok: false, size: f.size, error: e.message, isBinary: displayBin });
    }
  }
  preview.textContent = mergedText;
  document.getElementById('outputSize').textContent = fmtSize(new Blob([mergedText]).size);
  generateLog(logEntries, lastZipName ? `Local ZIP: ${lastZipName}` : 'Local Files');
  showStatus(t('status.merged', { ok, fail }), fail ? 'error' : 'success');
  document.getElementById('mergeLocalBtn').dataset.merged = 'true';
};

window._remergeLocal = () => { if (localFiles.length && document.getElementById('mergeLocalBtn').dataset.merged) document.getElementById('mergeLocalBtn').click(); };