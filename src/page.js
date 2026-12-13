// Page check: robots meta tags, the X-Robots-Tag header, and how much text a
// crawler that does not run JavaScript can read. Works on the raw HTML only.

import { looksLikeHtml } from './fetch.js';

// Directives that keep a page out of search results or AI answers.
export const LIMITING = new Set(['noindex', 'none', 'nosnippet', 'max-snippet:0']);
// Directives some sites use for AI, but that no major vendor documents.
export const UNOFFICIAL = new Set(['noai', 'noimageai']);
// Directives that only say "allowed" and need no mention.
const NEUTRAL = new Set(['all', 'index', 'follow', 'indexifembedded', 'max-snippet:-1', 'max-image-preview:large', 'max-video-preview:-1']);
// Directives that carry a value after a colon (so "max-snippet: 0" is not a bot name).
const VALUED = new Set(['max-snippet', 'max-image-preview', 'max-video-preview', 'unavailable_after']);

export const TEXT_OK = 150;
export const TEXT_LOW = 30;

function normDirective(d) {
  return d.trim().toLowerCase().replace(/\s*:\s*/, ':');
}

// "noindex, nofollow" or "googlebot: noindex, otherbot: nofollow".
export function parseXRobotsTag(value) {
  const out = [];
  if (!value) return out;
  let scope = '*';
  for (const raw of String(value).split(',')) {
    const part = raw.trim();
    if (!part) continue;
    const m = part.match(/^([a-z0-9_.-]+)\s*:\s*(.*)$/i);
    if (m && !VALUED.has(m[1].toLowerCase())) {
      scope = m[1];
      if (m[2].trim()) out.push({ scope, directive: normDirective(m[2]) });
      continue;
    }
    out.push({ scope, directive: normDirective(part) });
  }
  return out;
}

function attrs(tag) {
  const out = {};
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  let m;
  while ((m = re.exec(tag))) out[m[1].toLowerCase()] = m[3] ?? m[4] ?? m[5] ?? '';
  return out;
}

// <meta name="robots" content="..."> plus the same for named bots
// (googlebot, bingbot or any AI crawler token we know).
export function parseMetaRobots(html, tokens = []) {
  const names = new Map([['robots', '*'], ['googlebot', 'googlebot'], ['googlebot-news', 'googlebot-news'], ['bingbot', 'bingbot']]);
  for (const t of tokens) names.set(t.toLowerCase(), t);
  const out = [];
  const re = /<meta\b[^>]*>/gi;
  let m;
  while ((m = re.exec(html))) {
    const a = attrs(m[0]);
    const name = (a.name || '').trim().toLowerCase();
    if (!names.has(name) || a.content == null) continue;
    const directives = a.content.split(',').map(normDirective).filter(Boolean);
    out.push({ name, scope: names.get(name), content: a.content, directives });
  }
  return out;
}

function decodeEntities(s) {
  return s
    .replace(/&#(\d+);/g, (_, n) => safeChar(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => safeChar(parseInt(n, 16)))
    .replace(/&([a-z])(acute|grave|circ|uml|tilde);/gi, (_, l, m) => (l + { acute: '\u0301', grave: '\u0300', circ: '\u0302', uml: '\u0308', tilde: '\u0303' }[m.toLowerCase()]).normalize('NFC'))
    .replace(/&(nbsp|amp|lt|gt|quot|apos);/gi, (_, n) => ({ nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[n.toLowerCase()])
    .replace(/&[a-z][a-z0-9]*;/gi, '');
}

function safeChar(code) {
  try { return String.fromCodePoint(code); } catch { return ' '; }
}

// The text a crawler sees without running JavaScript.
export function visibleText(html) {
  const body = String(html || '')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<head\b[\s\S]*?<\/head>/gi, ' ')
    .replace(/<(script|style|noscript|template|svg|iframe|object|canvas)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
  return decodeEntities(body).replace(/\s+/g, ' ').trim();
}

export function countWords(text) {
  return (String(text || '').match(/[\p{L}\p{N}][\p{L}\p{N}'’_-]*/gu) || []).length;
}

export function pageTitle(html) {
  const m = String(html || '').match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  return m ? decodeEntities(m[1]).replace(/\s+/g, ' ').trim() : null;
}

// Empty mount points that client-side apps fill in with JavaScript.
export function looksLikeAppShell(html) {
  return /<div\b[^>]*\bid\s*=\s*["']?(root|app|__next|__nuxt|svelte|q-app)["']?[^>]*>\s*<\/div>/i.test(html)
    || /<app-root\b[^>]*>\s*<\/app-root>/i.test(html);
}

export function noscriptAsksForJs(html) {
  const re = /<noscript\b[^>]*>([\s\S]*?)<\/noscript\s*>/gi;
  let m;
  while ((m = re.exec(html))) if (/javascript/i.test(m[1])) return true;
  return false;
}

export function textLevel(words) {
  if (words >= TEXT_OK) return 'ok';
  if (words >= TEXT_LOW) return 'low';
  return 'js';
}

// Pages from bot firewalls and CDNs that ask the visitor to prove it is human.
const CHALLENGE_MARKERS = [
  /<title>\s*Just a moment\.\.\.\s*<\/title>/i,
  /challenges\.cloudflare\.com|_cf_chl_opt|cf-chl-/i,
  /<title>\s*Attention Required! \| Cloudflare\s*<\/title>/i,
  /captcha-delivery\.com/i, // DataDome
  /px-captcha|_pxCaptcha/i, // HUMAN (PerimeterX)
  /Vercel Security Checkpoint/i,
  /<title>\s*Sucuri WebSite Firewall/i,
];

export function detectChallenge(res) {
  if (!res || res.status == null) return false;
  const mitigated = (res.headers?.['cf-mitigated'] || '').toLowerCase();
  if (mitigated === 'challenge') return true;
  if (res.status >= 200 && res.status < 300 && !/text\/html/i.test(res.contentType || '')) return false;
  const head = String(res.text || '').slice(0, 64 * 1024);
  return CHALLENGE_MARKERS.some((re) => re.test(head));
}

export function isHtmlResponse(res) {
  return /html/i.test(res.contentType || '') || (!res.contentType && looksLikeHtml(res.text));
}

export function analyzePage(res, tokens = []) {
  const out = {
    url: res.url,
    finalUrl: res.finalUrl,
    status: res.status,
    error: res.error || null,
    redirects: res.redirects || [],
    contentType: res.contentType || null,
    bytes: res.bytes ?? null,
    truncated: !!res.truncated,
    challenge: detectChallenge(res),
    isHtml: false,
    title: null,
    words: null,
    textLevel: null,
    appShell: false,
    noscriptJs: false,
    metaRobots: [],
    xRobotsTag: [],
    directives: [],
  };
  if (res.status == null) return out;

  out.xRobotsTag = parseXRobotsTag(res.headers?.['x-robots-tag']);
  for (const x of out.xRobotsTag) addDirective(out.directives, x.directive, 'header', x.scope);

  const ok = res.status >= 200 && res.status < 300;
  out.isHtml = isHtmlResponse(res);
  if (!ok || !out.isHtml || out.challenge) return out;

  const html = res.text || '';
  out.metaRobots = parseMetaRobots(html, tokens);
  for (const meta of out.metaRobots) for (const d of meta.directives) addDirective(out.directives, d, 'meta', meta.scope);
  out.title = pageTitle(html);
  out.words = countWords(visibleText(html));
  out.textLevel = textLevel(out.words);
  out.appShell = looksLikeAppShell(html);
  out.noscriptJs = noscriptAsksForJs(html);
  return out;
}

function addDirective(list, directive, source, scope) {
  if (!directive || NEUTRAL.has(directive)) return;
  const kind = LIMITING.has(directive) ? 'limiting' : UNOFFICIAL.has(directive) ? 'unofficial' : 'other';
  if (list.some((d) => d.directive === directive && d.source === source && d.scope === scope)) return;
  list.push({ directive, source, scope, kind });
}
