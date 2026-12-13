// Small fetch wrapper: follows up to 5 redirects by hand (so we can report
// them), caps the body size and times out. Uses only the global fetch, so it
// also runs in browsers and Cloudflare Workers.

export const DEFAULT_USER_AGENT = 'ai-crawler-check/0.2';

// A normal desktop browser, used as the baseline for the page check and the
// firewall test, so the answer matches what a visitor gets.
export const BROWSER_USER_AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export const ACCEPT_TEXT = 'text/plain, text/markdown;q=0.9, */*;q=0.5';
export const ACCEPT_HTML = 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8';

export async function fetchText(url, options = {}) {
  const {
    userAgent = DEFAULT_USER_AGENT,
    timeoutMs = 10000,
    maxRedirects = 5,
    maxBytes = 512 * 1024,
    accept = ACCEPT_TEXT,
    fetchImpl = globalThis.fetch,
  } = options;

  const redirects = [];
  let current = url;

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    let response;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      response = await fetchImpl(current, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'user-agent': userAgent,
          accept,
        },
      });
    } catch (err) {
      clearTimeout(timer);
      return {
        url,
        finalUrl: current,
        status: null,
        error: err?.name === 'AbortError' ? 'timeout' : String(err?.cause?.code || err?.message || err),
        redirects,
      };
    }

    const location = response.headers.get('location');
    if (response.status >= 300 && response.status < 400 && location) {
      clearTimeout(timer);
      try { await response.body?.cancel(); } catch { /* ignore */ }
      redirects.push({ from: current, to: new URL(location, current).href, status: response.status });
      current = new URL(location, current).href;
      continue;
    }

    try {
      const { text, bytes, truncated } = await readCapped(response, maxBytes);
      return {
        url,
        finalUrl: current,
        status: response.status,
        contentType: response.headers.get('content-type') || '',
        headers: headersToObject(response.headers),
        text,
        bytes,
        truncated,
        redirects,
      };
    } catch (err) {
      return {
        url,
        finalUrl: current,
        status: response.status,
        headers: headersToObject(response.headers),
        error: err?.name === 'AbortError' ? 'timeout' : String(err?.message || err),
        redirects,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  return { url, finalUrl: current, status: null, error: 'too_many_redirects', redirects };
}

function headersToObject(headers) {
  const out = {};
  for (const [name, value] of headers) out[name.toLowerCase()] = value;
  return out;
}

async function readCapped(response, maxBytes) {
  if (!response.body) {
    const text = await response.text();
    return { text, bytes: text.length, truncated: false };
  }
  const reader = response.body.getReader();
  const chunks = [];
  let bytes = 0;
  let truncated = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (bytes + value.byteLength > maxBytes) {
      chunks.push(value.slice(0, maxBytes - bytes));
      bytes = maxBytes;
      truncated = true;
      try { await reader.cancel(); } catch { /* ignore */ }
      break;
    }
    chunks.push(value);
    bytes += value.byteLength;
  }
  const all = new Uint8Array(bytes);
  let offset = 0;
  for (const c of chunks) { all.set(c, offset); offset += c.byteLength; }
  return { text: new TextDecoder('utf-8').decode(all), bytes, truncated };
}

// True when the body is an HTML page (often a soft 404 or an app shell).
export function looksLikeHtml(text) {
  return /^\s*(<!doctype html|<html[\s>]|<head[\s>])/i.test(String(text || '').slice(0, 1024));
}
