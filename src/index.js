// Core check. Uses only web-standard APIs (fetch, URL), so the same code can
// later run in a browser or a Cloudflare Worker.

import { CRAWLERS, CATEGORIES } from './crawlers.js';
import { parseRobots, checkCrawler } from './robots.js';
import { analyzeLlms } from './llms.js';
import { fetchText, looksLikeHtml, BROWSER_USER_AGENT, ACCEPT_HTML } from './fetch.js';
import { analyzePage } from './page.js';
import { firewallTest } from './firewall.js';

export { CRAWLERS, CATEGORIES } from './crawlers.js';
export { parseRobots, checkCrawler, evaluate, selectGroup } from './robots.js';
export { analyzeLlms } from './llms.js';
export { analyzePage, parseMetaRobots, parseXRobotsTag, visibleText, countWords } from './page.js';
export { firewallTest, BOT_AGENTS } from './firewall.js';

export const VERSION = '0.2.0';

export function normalizeTarget(input) {
  let raw = String(input || '').trim();
  if (!raw) throw new Error('missing_url');
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) raw = 'https://' + raw;
  const url = new URL(raw);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('bad_protocol');
  return { origin: url.origin, path: url.pathname + url.search };
}

// How a crawler should treat robots.txt, from its fetch result
// (RFC 9309, section 2.3.1).
export function robotsState(res) {
  if (res.error === 'too_many_redirects') return 'unavailable';
  // No HTTP answer at all (DNS, timeout, refused): RFC 9309 says crawlers
  // treat that as "blocked", but from here we can't tell whether the site
  // or our own connection failed, so we report it as not checked.
  if (res.status == null) return 'error';
  if (res.status >= 200 && res.status < 300) return 'ok';
  if (res.status === 429) return 'unreachable'; // Google treats 429 as a server error
  if (res.status >= 400 && res.status < 500) return 'unavailable';
  return 'unreachable';
}

export async function check(input, options = {}) {
  const { origin, path: inputPath } = normalizeTarget(input);
  const path = options.path || (inputPath && inputPath !== '/' ? inputPath : '/');
  const fetchOpts = {
    userAgent: options.userAgent,
    timeoutMs: options.timeoutMs,
    fetchImpl: options.fetchImpl,
  };

  const robotsUrl = origin + '/robots.txt';
  const llmsUrl = origin + '/llms.txt';
  const llmsFullUrl = origin + '/llms-full.txt';

  // The page check needs a real host. A local robots.txt test without a
  // site has none.
  const wantPage = !options.skipPage && !/\.invalid$/i.test(new URL(origin).hostname);
  const pageUrl = origin + path;

  const [robotsRes, llmsRes, llmsFullRes, pageRes] = await Promise.all([
    options.robotsText != null
      ? Promise.resolve({ url: robotsUrl, finalUrl: robotsUrl, status: 200, text: options.robotsText, redirects: [], local: true })
      : fetchText(robotsUrl, { ...fetchOpts, maxBytes: 500 * 1024 }),
    options.skipLlms ? null : fetchText(llmsUrl, { ...fetchOpts, maxBytes: 1024 * 1024 }),
    options.skipLlms ? null : fetchText(llmsFullUrl, { ...fetchOpts, maxBytes: 16 * 1024 }),
    wantPage
      ? fetchText(pageUrl, { ...fetchOpts, userAgent: options.userAgent || BROWSER_USER_AGENT, accept: ACCEPT_HTML, maxBytes: 2 * 1024 * 1024 })
      : null,
  ]);

  const robots = buildRobots(robotsRes);
  const crawlers = CRAWLERS.map((c) => {
    const decide = (p) => {
      if (robots.state === 'unavailable') return { allowed: true, matchedBy: 'no_robots', rule: null };
      if (robots.state === 'unreachable') return { allowed: false, matchedBy: 'unreachable', rule: null };
      if (robots.state === 'error') return { allowed: null, matchedBy: 'error', rule: null };
      return checkCrawler(robots.parsed, c.token, p);
    };
    return { ...c, root: decide('/'), path: decide(path) };
  });
  delete robots.parsed;

  const summary = {};
  for (const cat of CATEGORIES) {
    const list = crawlers.filter((c) => c.category === cat);
    summary[cat] = {
      total: list.length,
      blockedAtRoot: list.filter((c) => c.root.allowed === false).length,
      blockedAtPath: list.filter((c) => c.path.allowed === false).length,
    };
  }

  const page = pageRes ? analyzePage(pageRes, CRAWLERS.map((c) => c.token)) : null;
  let firewall = null;
  if (pageRes && options.firewall) {
    const robotsAllowed = Object.fromEntries(crawlers.map((c) => [c.token, c.path.allowed]));
    firewall = await firewallTest(pageRes.finalUrl || pageUrl, pageRes, {
      timeoutMs: options.timeoutMs,
      fetchImpl: options.fetchImpl,
      delayMs: options.firewallDelayMs,
      robotsAllowed,
    });
  }

  return {
    tool: { name: 'ai-crawler-check', version: VERSION },
    checkedAt: new Date().toISOString(),
    origin,
    path,
    robots,
    crawlers,
    summary,
    llms: llmsRes ? buildLlms(llmsRes) : null,
    llmsFull: llmsFullRes ? { url: llmsFullUrl, status: llmsFullRes.status, found: isFound(llmsFullRes), error: llmsFullRes.error || null } : null,
    page,
    firewall,
  };
}

function isFound(res) {
  return res.status >= 200 && res.status < 300 && !looksLikeHtml(res.text);
}

function buildRobots(res) {
  const state = robotsState(res);
  const out = {
    url: res.url,
    finalUrl: res.finalUrl,
    status: res.status,
    error: res.error || null,
    redirects: res.redirects || [],
    state,
    local: !!res.local,
    bytes: res.bytes ?? null,
    groups: 0,
    sitemaps: [],
    contentSignals: [],
    warnings: [],
    parsed: { groups: [] },
  };
  if (state !== 'ok') return out;

  const parsed = parseRobots(res.text);
  out.parsed = parsed;
  out.groups = parsed.groups.length;
  out.sitemaps = parsed.sitemaps;
  out.contentSignals = parsed.contentSignals;
  out.warnings.push(...parsed.warnings);
  if (looksLikeHtml(res.text)) out.warnings.push({ code: 'robots_is_html' });
  else if (res.contentType && !/text\/plain/i.test(res.contentType)) {
    out.warnings.push({ code: 'robots_content_type', value: res.contentType });
  }
  if (res.truncated) out.warnings.push({ code: 'robots_too_big' });
  if (!parsed.groups.length && !looksLikeHtml(res.text)) out.warnings.push({ code: 'robots_no_groups' });
  const crossHost = (res.redirects || []).some((r) => new URL(r.to).host !== new URL(res.url).host);
  if (crossHost) out.warnings.push({ code: 'robots_redirect_host', value: res.finalUrl });
  return out;
}

function buildLlms(res) {
  const out = {
    url: res.url,
    finalUrl: res.finalUrl,
    status: res.status,
    error: res.error || null,
    redirects: res.redirects || [],
    contentType: res.contentType || null,
    bytes: res.bytes ?? null,
    found: false,
    title: null,
    summary: null,
    sections: [],
    linkCount: 0,
    checks: [],
  };
  if (res.status == null || res.status < 200 || res.status >= 300) return out;
  if (looksLikeHtml(res.text)) {
    out.checks.push({ id: 'html', level: 'fail' });
    return out;
  }
  out.found = true;
  if (res.contentType && !/text\/(plain|markdown|x-markdown)/i.test(res.contentType)) {
    out.checks.push({ id: 'content_type', level: 'warn', value: res.contentType });
  }
  if (res.truncated) out.checks.push({ id: 'too_big', level: 'warn' });
  const a = analyzeLlms(res.text, res.finalUrl);
  out.title = a.title;
  out.summary = a.summary;
  out.sections = a.sections.map((s) => ({ title: s.title, links: s.links.length }));
  out.linkCount = a.linkCount;
  out.checks.push(...a.checks);
  return out;
}
