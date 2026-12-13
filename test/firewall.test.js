import { test } from 'node:test';
import assert from 'node:assert/strict';
import { check } from '../src/index.js';
import { classify, BOT_AGENTS } from '../src/firewall.js';
import { renderText } from '../src/report.js';

const PAGE = `<html><head><title>Home</title></head><body><p>${Array.from({ length: 300 }, () => 'texto').join(' ')}</p></body></html>`;

// A site whose firewall blocks GPTBot and challenges ClaudeBot, while its
// robots.txt allows everyone.
function siteFetch({ baselineStatus = 200 } = {}) {
  const seen = [];
  const impl = async (url, init) => {
    const ua = init.headers['user-agent'];
    seen.push({ url, ua });
    if (url.endsWith('/robots.txt')) return new Response('User-agent: *\nAllow: /\n', { status: 200, headers: { 'content-type': 'text/plain' } });
    if (url.endsWith('.txt')) return new Response('nope', { status: 404 });
    if (/GPTBot/.test(ua)) return new Response('Forbidden', { status: 403 });
    if (/ClaudeBot/.test(ua)) return new Response('<html><head><title>Just a moment...</title></head></html>', { status: 403, headers: { 'content-type': 'text/html', 'cf-mitigated': 'challenge' } });
    if (/CCBot/.test(ua)) return new Response('<html><body>Hi</body></html>', { status: 200, headers: { 'content-type': 'text/html' } });
    return new Response(PAGE, { status: /Chrome/.test(ua) ? baselineStatus : 200, headers: { 'content-type': 'text/html' } });
  };
  impl.seen = seen;
  return impl;
}

test('classify compares each bot with the browser', () => {
  const base = { status: 200, finalUrl: 'https://e.com/', words: 300 };
  assert.equal(classify(base, { status: 200, finalUrl: 'https://e.com/', contentType: 'text/html', headers: {}, text: PAGE }), 'same');
  assert.equal(classify(base, { status: 403, finalUrl: 'https://e.com/', headers: {}, text: '' }), 'blocked');
  assert.equal(classify(base, { status: 429, finalUrl: 'https://e.com/', headers: {}, text: '' }), 'limited');
  assert.equal(classify(base, { status: null, error: 'timeout', finalUrl: 'https://e.com/' }), 'error');
  assert.equal(classify(base, { status: 200, finalUrl: 'https://e.com/blocked', contentType: 'text/html', headers: {}, text: PAGE }), 'different');
});

test('the firewall test finds bots the server blocks although robots.txt allows them', async () => {
  const fetchImpl = siteFetch();
  const r = await check('example.com', { fetchImpl, firewall: true, firewallDelayMs: 0 });
  assert.equal(r.firewall.conclusive, true);
  assert.equal(r.firewall.bots.length, BOT_AGENTS.length);
  const v = Object.fromEntries(r.firewall.bots.map((b) => [b.token, b.verdict]));
  assert.equal(v.GPTBot, 'blocked');
  assert.equal(v.ClaudeBot, 'challenge');
  assert.equal(v.CCBot, 'different');
  assert.equal(v.PerplexityBot, 'same');
  assert.equal(r.firewall.bots.find((b) => b.token === 'GPTBot').robotsAllowed, true);
  const es = renderText(r, { lang: 'es' });
  assert.match(es, /GPTBot\s+403\s+BLOQUEADO por el servidor · el robots.txt sí lo permite/);
  assert.match(es, /2 de 8 bots bloqueados/);
  assert.match(es, /pista, no una prueba/);
});

test('the firewall test is skipped when a browser gets no normal answer', async () => {
  const r = await check('example.com', { fetchImpl: siteFetch({ baselineStatus: 503 }), firewall: true, firewallDelayMs: 0 });
  assert.equal(r.firewall.conclusive, false);
  assert.equal(r.firewall.bots.length, 0);
  assert.match(renderText(r), /can't be compared/);
});

test('without --firewall only one page request is made, and the report says how to run it', async () => {
  const fetchImpl = siteFetch();
  const r = await check('example.com', { fetchImpl });
  assert.equal(r.firewall, null);
  assert.equal(fetchImpl.seen.filter((s) => !s.url.endsWith('.txt')).length, 1);
  assert.match(renderText(r), /Add --firewall/);
  assert.match(renderText(r), /Text visible without JavaScript: 300 words/);
});
