/* ===== cache.js ===== */
async function fetchWithCache(rawUrl, meta) {
  if (fetchCache.has(rawUrl)) { const cached = fetchCache.get(rawUrl); if (cached.ok) return { ...cached, fromCache: true }; }
  const result = { ok: false, isBinary: false, size: 0, mime: '', content: null, error: null, fromCache: false };
  try {
    const res = await fetch(rawUrl, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const ct = res.headers.get('content-type') || '';
    const buf = await res.arrayBuffer();
    result.size = buf.byteLength;
    result.mime = mimeOf(meta.path || meta.original || rawUrl);
    if (meta.forceText) {
      result.isBinary = false;
      result.content = new TextDecoder().decode(buf);
      result.ok = true;
    } else if (meta.forceBinary) {
      result.isBinary = true;
      if (meta.mode === 'base64') result.content = arrToB64(buf);
      result.ok = true;
    } else {
      result.isBinary = isBin(meta.path || meta.original || rawUrl) || /image|octet|pdf|zip/.test(ct);
      const contentLooksBinary = isContentBinary(buf);
      if (contentLooksBinary && !result.isBinary) result.isBinary = true;
      if (result.isBinary && meta.mode !== 'base64') result.ok = true;
      else if (result.isBinary) { result.content = arrToB64(buf); result.ok = true; }
      else { result.content = new TextDecoder().decode(buf); result.ok = true; }
    }
  } catch (e) { result.error = e.message; }
  const toStore = { ...result };
  delete toStore.fromCache;
  fetchCache.set(rawUrl, toStore);
  return result;
}