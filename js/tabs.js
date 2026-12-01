/* ===== tabs.js ===== */
document.querySelectorAll('.mode-tab').forEach(t => t.onclick = () => {
  document.querySelectorAll('.mode-tab,.panel').forEach(el => el.classList.remove('active'));
  t.classList.add('active');
  document.getElementById('panel-' + t.dataset.mode).classList.add('active');
  clearStatus();
});

document.getElementById('copyBtn').onclick = () => copyToClipboard(mergedText);
document.getElementById('downloadBtn').onclick = () => { if (!mergedText) return; saveAs(new Blob([mergedText], { type: 'text/plain' }), document.getElementById('filename').value || 'merged.txt'); };
document.getElementById('saveLogBtn').onclick = () => { if (!currentLog) return; saveAs(new Blob([currentLog], { type: 'text/plain' }), `merge-log-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.txt`); };