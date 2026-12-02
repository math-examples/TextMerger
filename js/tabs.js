/* ===== tabs.js ===== */
document.querySelectorAll('.mode-tab').forEach(t => t.onclick = () => {
  document.querySelectorAll('.mode-tab,.panel').forEach(el => el.classList.remove('active'));
  t.classList.add('active');
  document.getElementById('panel-' + t.dataset.mode).classList.add('active');
  clearStatus();
  if (typeof applyLang === 'function') applyLang();
});
document.getElementById('copyBtn').onclick = () => copyToClipboard(mergedText);
document.getElementById('downloadBtn').onclick = () => { if (!mergedText) return; saveAs(new Blob([mergedText], { type: 'text/plain' }), document.getElementById('filename').value || 'merged.txt'); };
document.getElementById('saveLogBtn').onclick = () => { if (!currentLog) return; saveAs(new Blob([currentLog], { type: 'text/plain' }), `merge-log-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.txt`); };
document.getElementById('separatorMode').addEventListener('change', function() {
  document.getElementById('customSeparatorRow').style.display = this.value === 'custom' ? 'block' : 'none';
  if (urlData.length) buildUrlMerge();
  if (typeof _remergeRepo === 'function') _remergeRepo();
  if (typeof _remergeLocal === 'function') _remergeLocal();
});
document.getElementById('customSeparator').addEventListener('input', debounce(function() {
  if (getSeparatorMode() !== 'custom') return;
  if (urlData.length) buildUrlMerge();
  if (typeof _remergeRepo === 'function') _remergeRepo();
  if (typeof _remergeLocal === 'function') _remergeLocal();
}, 300));