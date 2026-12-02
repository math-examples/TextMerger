const i18n = {
  en: {
    'app.title': '📎 TextMerger',
    'app.subtitle': '— Merge text files into one',
    'app.description': 'TextMerger — Combine multiple text files, code, and binary (encoded) into a single text file for LLM context.',

    // Tabs
    'tab.urls': '🔗 URL List',
    'tab.repo': '📁 GitHub Repo',
    'tab.local': '📂 Local Files',

    // URL mode
    'url.label': 'File URLs (one per line)',
    'url.placeholder': 'https://github.com/user/repo/blob/main/a.js\nhttps://raw.githubusercontent.com/user/repo/main/README.md',
    'url.mergeBtn': 'Fetch & Merge',
    'url.remixBtn': '🔄 Re-merge in Order',
    'url.retryBtn': '🔄 Retry Failed',

    // Repo mode
    'repo.label': 'GitHub Repository URL',
    'repo.placeholder': 'https://github.com/owner/repo or .../tree/v1.0.0 or .../commit/abc123',
    'repo.hint': 'Supports: root, <code>/tree/&lt;branch|tag&gt;</code>, <code>/blob/&lt;branch&gt;/...</code>, <code>/commit/&lt;sha&gt;</code>',
    'repo.maxKb': 'Max KB:',
    'repo.skipBinaries': 'Auto-skip binaries',
    'repo.loadBtn': 'Load Repo Files',
    'repo.mergeBtn': 'Merge Selected (per-file)',

    // Local mode
    'local.dropzone.text': '📂 Drag & drop files or zip archives here, or',
    'local.dropzone.choose': 'Choose Files',
    'local.dropzone.zipHint': 'You can also upload a <b>.zip</b> downloaded from GitHub — it will be extracted automatically.',
    'local.dropzone.clearZip': 'Clear list before extracting zip',
    'local.mergeBtn': 'Merge Selected',

    // Binary mode
    'binary.label': 'Binary:',
    'binary.skip': 'Skip',
    'binary.stub': 'Stub (AI-friendly)',
    'binary.base64': 'Base64',

    // Select actions
    'sel.all': 'All',
    'sel.none': 'None',
    'sel.text': 'Text',
    'sel.bin': 'Binaries Too',
    'sel.clearAll': 'Clear All',

    // Sort
    'sort.label': 'Sort:',
    'sort.custom': 'Custom (drag ↑↓)',
    'sort.nameAsc': 'Name A→Z',
    'sort.nameDesc': 'Name Z→A',
    'sort.sizeAsc': 'Size ↑',
    'sort.sizeDesc': 'Size ↓',
    'sort.dragHint': 'Drag ⠿ or use ↑↓ to reorder:',

    // Separator
    'sep.label': 'File separators:',
    'sep.headers': 'Header comments (/* === path === */)',
    'sep.newline': 'Single newline (\\n)',
    'sep.none': 'None (raw concatenation)',
    'sep.custom': 'Custom…',
    'sep.customLabel': 'Custom separator',
    'sep.customHint': 'use <code>{path}</code> for file path, or leave out for static text',
    'sep.hint': 'Controls what (if anything) is inserted between merged files',

    // Output
    'output.filename': 'Output Filename',
    'output.copyBtn': '📋 Copy',
    'output.downloadBtn': '💾 Download',
    'output.saveLogBtn': '📋 Save Log',
    'output.preview': 'Preview',
    'output.previewPlaceholder': 'Merged content will appear here…',

    // Log
    'log.title': '📋 Merge Log',

    // Zip toolbar
    'zip.toolbar': '📦 Download full archive instantly:',
    'zip.downloadBtn': '⬇️ Download Repo Zip',
    'zip.switchHint': 'then switch to',

    // Empty state
    'empty.noFiles': 'No files yet — drag & drop or browse to add',

    // Status messages
    'status.enterUrls': 'Enter URLs',
    'status.enterRepoUrl': 'Enter repo URL',
    'status.invalidRepoUrl': 'Invalid GitHub URL',
    'status.selectFiles': 'Select files',
    'status.loading': 'Loading…',
    'status.resolving': '🔍 Resolving ref…',
    'status.loadingZip': '📦 Loading zip support (JSZip)...',
    'status.extracting': '📦 Extracting {name}…',
    'status.zipExtracted': '✅ Zip extracted: {added} added{skipped}',
    'status.zipFailed': '❌ Zip extraction failed: {error}',
    'status.zipEnterFirst': '❌ Enter a repo URL first',
    'status.zipInvalid': '❌ Invalid GitHub URL',
    'status.zipDownloading': '✅ Downloading zip for ref: {ref}',
    'status.merged': '✅ {ok} merged, ❌ {fail} failed',
    'status.allCached': '✅ All {count} files from cache, merged instantly',
    'status.repoLoaded': '✅ {count} files loaded (ref: {ref})',
    'status.fetching': 'Fetching {count} files…',
    'status.fetchingMixed': 'Fetching {new} new, {cached} cached…',
    'status.fetchProgress': 'Fetching {done} / {total}…',
    'status.copied': '📋 Copied to clipboard',
    'status.copyFailed': '❌ Copy failed — please copy manually',
    'status.reading': 'Reading {count}…',
  },

  zh: {
    'app.title': '📎 TextMerger',
    'app.subtitle': '— 将文本文件合并为一个',
    'app.description': 'TextMerger — 将多个文本文件、代码和二进制（编码后）合并为单个文本文件，用于 LLM 上下文。',

    'tab.urls': '🔗 URL 列表',
    'tab.repo': '📁 GitHub 仓库',
    'tab.local': '📂 本地文件',

    'url.label': '文件 URL（每行一个）',
    'url.placeholder': 'https://github.com/user/repo/blob/main/a.js\nhttps://raw.githubusercontent.com/user/repo/main/README.md',
    'url.mergeBtn': '获取并合并',
    'url.remixBtn': '🔄 按序重新合并',
    'url.retryBtn': '🔄 重试失败项',

    'repo.label': 'GitHub 仓库 URL',
    'repo.placeholder': 'https://github.com/owner/repo 或 .../tree/v1.0.0 或 .../commit/abc123',
    'repo.hint': '支持：根目录、<code>/tree/&lt;分支|标签&gt;</code>、<code>/blob/&lt;分支&gt;/...</code>、<code>/commit/&lt;sha&gt;</code>',
    'repo.maxKb': '最大 KB：',
    'repo.skipBinaries': '自动跳过二进制文件',
    'repo.loadBtn': '加载仓库文件',
    'repo.mergeBtn': '合并选中项（逐文件）',

    'local.dropzone.text': '📂 将文件或 zip 压缩包拖放到此处，或',
    'local.dropzone.choose': '选择文件',
    'local.dropzone.zipHint': '你也可以上传从 GitHub 下载的 <b>.zip</b> 文件 — 它会自动解压。',
    'local.dropzone.clearZip': '解压 zip 前清空列表',
    'local.mergeBtn': '合并选中项',

    'binary.label': '二进制：',
    'binary.skip': '跳过',
    'binary.stub': '占位（AI 友好）',
    'binary.base64': 'Base64',

    'sel.all': '全选',
    'sel.none': '全不选',
    'sel.text': '仅文本',
    'sel.bin': '含二进制',
    'sel.clearAll': '清空全部',

    'sort.label': '排序：',
    'sort.custom': '自定义（拖拽 ↑↓）',
    'sort.nameAsc': '名称 A→Z',
    'sort.nameDesc': '名称 Z→A',
    'sort.sizeAsc': '大小 ↑',
    'sort.sizeDesc': '大小 ↓',
    'sort.dragHint': '拖拽 ⠿ 或使用 ↑↓ 重新排序：',

    'sep.label': '文件分隔符：',
    'sep.headers': '头部注释 (/* === 路径 === */)',
    'sep.newline': '单个换行 (\\n)',
    'sep.none': '无（直接拼接）',
    'sep.custom': '自定义…',
    'sep.customLabel': '自定义分隔符',
    'sep.customHint': '使用 <code>{path}</code> 表示文件路径，留空则为静态文本',
    'sep.hint': '控制合并文件之间插入的内容（如果有）',

    'output.filename': '输出文件名',
    'output.copyBtn': '📋 复制',
    'output.downloadBtn': '💾 下载',
    'output.saveLogBtn': '📋 保存日志',
    'output.preview': '预览',
    'output.previewPlaceholder': '合并后的内容将显示在这里…',

    'log.title': '📋 合并日志',

    'zip.toolbar': '📦 立即下载完整归档：',
    'zip.downloadBtn': '⬇️ 下载仓库 Zip',
    'zip.switchHint': '然后切换到',

    'empty.noFiles': '暂无文件 — 拖放或浏览添加',

    'status.enterUrls': '请输入 URL',
    'status.enterRepoUrl': '请输入仓库 URL',
    'status.invalidRepoUrl': '无效的 GitHub URL',
    'status.selectFiles': '请选择文件',
    'status.loading': '加载中…',
    'status.resolving': '🔍 解析引用中…',
    'status.loadingZip': '📦 正在加载 zip 支持 (JSZip)...',
    'status.extracting': '📦 正在解压 {name}…',
    'status.zipExtracted': '✅ Zip 解压完成：新增 {added}{skipped}',
    'status.zipFailed': '❌ Zip 解压失败：{error}',
    'status.zipEnterFirst': '❌ 请先输入仓库 URL',
    'status.zipInvalid': '❌ 无效的 GitHub URL',
    'status.zipDownloading': '✅ 正在下载 zip，引用：{ref}',
    'status.merged': '✅ {ok} 个成功，❌ {fail} 个失败',
    'status.allCached': '✅ 全部 {count} 个文件来自缓存，已即时合并',
    'status.repoLoaded': '✅ 已加载 {count} 个文件（引用：{ref}）',
    'status.fetching': '正在获取 {count} 个文件…',
    'status.fetchingMixed': '正在获取 {new} 个新文件，{cached} 个来自缓存…',
    'status.fetchProgress': '正在获取 {done} / {total}…',
    'status.copied': '📋 已复制到剪贴板',
    'status.copyFailed': '❌ 复制失败 — 请手动复制',
    'status.reading': '正在读取 {count} 个文件…',
  }
};

let currentLang = (() => {
  const lang = navigator.language || navigator.userLanguage || 'en';
  return lang.startsWith('zh') ? 'zh' : 'en';
})();

function detectLang() {
  const lang = navigator.language || navigator.userLanguage || 'en';
  return lang.startsWith('zh') ? 'zh' : 'en';
}

function setLang(lang) {
  currentLang = lang;
  applyLang();
}

function t(key, params = {}) {
  const dict = i18n[currentLang] || i18n.en;
  let str = dict[key] || i18n.en[key] || key;
  Object.keys(params).forEach(k => {
    str = str.replace(new RegExp('\\{' + k + '\\}', 'g'), params[k]);
  });
  return str;
}

function applyLang() {
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.dataset.i18n;
    el.textContent = t(key);
  });
  document.querySelectorAll('[data-i18n-html]').forEach(el => {
    const key = el.dataset.i18nHtml;
    el.innerHTML = t(key);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  });
  // Update empty state pseudo-element text via CSS variable
  document.documentElement.style.setProperty('--empty-text', '"' + t('empty.noFiles') + '"');
}