import { test } from 'node:test';
import assert from 'node:assert/strict';
import { check, normalizeTarget, robotsState } from '../src/index.js';
import { renderText } from '../src/report.js';

// A fake fetch: routes maps a URL to [status, body, headers].
function fakeFetch(routes) {
  const seen = [];
  const impl = async (url, init) => {
    seen.push({ url, ua: init.headers['user-agent'] });
    const route = routes[url];
    if (!route) return new Response('not found', { status: 404 });
    if (route === 'network') throw new TypeError('fetch failed');
    const [status, body, headers = {}] = route;
    return new Response(body, { status, headers });
  };
  impl.seen = seen;
  return impl;
}

const ROBOTS = 'User-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nDisallow: /admin/\n';
const LLMS = '# Example\n\n> Summary\n\n## Pages\n- [Home](/)\n';

test('normalizeTarget accepts domains and URLs', () => {
  assert.deepEqual(normalizeTarget('example.com'), { origin: 'https://example.com', path: '/' });
  assert.deepEqual(normalizeTarget('http://example.com/blog/?a=1'), { origin: 'http://example.com', path: '/blog/?a=1' });
  assert.throws(() => normalizeTarget('ftp://example.com'));
});

test('robotsState follows RFC 9309', () => {
  assert.equal(robotsState({ status: 200 }), 'ok');
  assert.equal(robotsState({ status: 404 }), 'unavailable');
  assert.equal(robotsState({ status: 403 }), 'unavailable');
  assert.equal(robotsState({ status: 429 }), 'unreachable');
  assert.equal(robotsState({ status: 503 }), 'unreachable');
  assert.equal(robotsState({ status: null, error: 'timeout' }), 'error');
  assert.equal(robotsState({ status: null, error: 'too_many_redirects' }), 'unavailable');
});

test('full check with robots.txt and llms.txt', async () => {
  const fetchImpl = fakeFetch({
    'https://example.com/robots.txt': [200, ROBOTS, { 'content-type': 'text/plain' }],
    'https://example.com/llms.txt': [200, LLMS, { 'content-type': 'text/plain; charset=utf-8' }],
  });
  const r = await check('example.com', { fetchImpl, path: '/admin/users' });
  const gpt = r.crawlers.find((c) => c.token === 'GPTBot');
  const claude = r.crawlers.find((c) => c.token === 'ClaudeBot');
  assert.equal(gpt.root.allowed, false);
  assert.equal(claude.root.allowed, true);
  assert.equal(claude.path.allowed, false);
  assert.equal(r.summary.training.blockedAtRoot, 1);
  assert.equal(r.llms.found, true);
  assert.equal(r.llms.title, 'Example');
  assert.equal(r.llmsFull.found, false);
  // generic User-Agent for the files, a normal browser for the page; nothing personal
  const files = fetchImpl.seen.filter((s) => /\.txt$/.test(s.url));
  assert.ok(files.length === 3 && files.every((s) => s.ua === 'ai-crawler-check/0.2'));
  const page = fetchImpl.seen.find((s) => s.url === 'https://example.com/admin/users');
  assert.match(page.ua, /^Mozilla\/5\.0 .*Chrome\//);
  // both languages render
  assert.match(renderText(r, { lang: 'en' }), /GPTBot.*BLOCKED/);
  assert.match(renderText(r, { lang: 'es' }), /GPTBot.*BLOQUEADO/);
});

test('a 404 robots.txt means everything is allowed', async () => {
  const r = await check('example.com', { fetchImpl: fakeFetch({}), skipLlms: true });
  assert.equal(r.robots.state, 'unavailable');
  assert.ok(r.crawlers.every((c) => c.root.allowed));
});

test('a 5xx means blocked; a failed request means not checked', async () => {
  const r1 = await check('example.com', { fetchImpl: fakeFetch({ 'https://example.com/robots.txt': [503, 'down'] }), skipLlms: true });
  assert.equal(r1.robots.state, 'unreachable');
  assert.ok(r1.crawlers.every((c) => !c.root.allowed));
  const r2 = await check('example.com', { fetchImpl: fakeFetch({ 'https://example.com/robots.txt': 'network' }), skipLlms: true });
  assert.equal(r2.robots.state, 'error');
  assert.ok(r2.crawlers.every((c) => c.root.allowed === null));
  assert.equal(r2.summary.training.blockedAtRoot, 0);
  assert.match(renderText(r2), /not checked/);
});

test('redirects are followed and reported', async () => {
  const fetchImpl = fakeFetch({
    'https://example.com/robots.txt': [301, '', { location: 'https://www.example.com/robots.txt' }],
    'https://www.example.com/robots.txt': [200, ROBOTS, { 'content-type': 'text/plain' }],
  });
  const r = await check('example.com', { fetchImpl, skipLlms: true });
  assert.equal(r.robots.finalUrl, 'https://www.example.com/robots.txt');
  assert.equal(r.robots.redirects.length, 1);
  assert.ok(r.robots.warnings.some((w) => w.code === 'robots_redirect_host'));
  assert.equal(r.crawlers.find((c) => c.token === 'GPTBot').root.allowed, false);
});

test('an HTML page served as robots.txt or llms.txt is flagged', async () => {
  const html = '<!DOCTYPE html><html><body>Home</body></html>';
  const fetchImpl = fakeFetch({
    'https://example.com/robots.txt': [200, html, { 'content-type': 'text/html' }],
    'https://example.com/llms.txt': [200, html, { 'content-type': 'text/html' }],
  });
  const r = await check('example.com', { fetchImpl });
  assert.ok(r.robots.warnings.some((w) => w.code === 'robots_is_html'));
  assert.equal(r.llms.found, false);
  assert.equal(r.llms.checks[0].id, 'html');
});

test('a local robots.txt can be tested without fetching it', async () => {
  const r = await check('example.com', { robotsText: ROBOTS, skipLlms: true, fetchImpl: fakeFetch({}) });
  assert.equal(r.robots.local, true);
  assert.equal(r.crawlers.find((c) => c.token === 'GPTBot').root.allowed, false);
});

test('crawlers that share the * group are collapsed into one line', async () => {
  const r = await check('example.com', { robotsText: ROBOTS, skipLlms: true, skipPage: true, fetchImpl: fakeFetch({}) });
  const text = renderText(r, { lang: 'es' });
  assert.match(text, /^GPTBot .*BLOQUEADO/m);
  assert.doesNotMatch(text, /^ClaudeBot /m);
  assert.match(text, /Los otros 21 rastreadores: permitidos/);
  const full = renderText(r, { lang: 'es', full: true });
  assert.match(full, /^ClaudeBot .*permitido/m);
  assert.match(text, /no garantiza que una IA te cite/);
});

test('when every crawler gets the same answer the report says so in one line', async () => {
  const r = await check('example.com', { robotsText: 'User-agent: *\nDisallow:\n', skipLlms: true, skipPage: true, fetchImpl: fakeFetch({}) });
  assert.match(renderText(r), /All 22 crawlers: allowed/);
});
