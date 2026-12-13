import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseXRobotsTag, parseMetaRobots, visibleText, countWords, analyzePage, detectChallenge, looksLikeAppShell } from '../src/page.js';

test('X-Robots-Tag with and without bot names', () => {
  assert.deepEqual(parseXRobotsTag('noindex, nofollow'), [
    { scope: '*', directive: 'noindex' },
    { scope: '*', directive: 'nofollow' },
  ]);
  assert.deepEqual(parseXRobotsTag('googlebot: nosnippet, max-snippet: 0, GPTBot: noindex'), [
    { scope: 'googlebot', directive: 'nosnippet' },
    { scope: 'googlebot', directive: 'max-snippet:0' },
    { scope: 'GPTBot', directive: 'noindex' },
  ]);
  assert.deepEqual(parseXRobotsTag(''), []);
});

test('robots meta tags for all bots and for named bots', () => {
  const html = `<head>
    <meta content="noindex, NoFollow" name="robots">
    <meta name='GPTBot' content='noai'>
    <meta name="description" content="noindex is not a directive here">
    <meta name="googlebot" content="nosnippet" />
  </head>`;
  const metas = parseMetaRobots(html, ['GPTBot']);
  assert.equal(metas.length, 3);
  assert.deepEqual(metas[0], { name: 'robots', scope: '*', content: 'noindex, NoFollow', directives: ['noindex', 'nofollow'] });
  assert.equal(metas[1].scope, 'GPTBot');
  assert.deepEqual(metas[2].directives, ['nosnippet']);
});

test('visible text leaves out scripts, styles and the head', () => {
  const html = '<html><head><title>T</title><style>p{}</style></head><body><script>var a = "many words here";</script><p>Hola caf&eacute; &amp; mundo</p><noscript>Enable JavaScript</noscript><!-- hidden --></body></html>';
  assert.equal(visibleText(html), 'Hola café & mundo');
  assert.equal(countWords('Hola, mundo. Año 2026 — sí'), 5);
});

test('analyzePage reads header and meta directives and counts words', () => {
  const words = Array.from({ length: 200 }, (_, i) => `palabra${i}`).join(' ');
  const res = {
    url: 'https://example.com/', finalUrl: 'https://example.com/', status: 200, redirects: [],
    contentType: 'text/html; charset=utf-8',
    headers: { 'x-robots-tag': 'noai' },
    text: `<html><head><title>Inicio</title><meta name="robots" content="index, follow, max-snippet:0"></head><body><p>${words}</p></body></html>`,
  };
  const p = analyzePage(res, ['GPTBot']);
  assert.equal(p.title, 'Inicio');
  assert.equal(p.words, 200);
  assert.equal(p.textLevel, 'ok');
  assert.deepEqual(p.directives, [
    { directive: 'noai', source: 'header', scope: '*', kind: 'unofficial' },
    { directive: 'max-snippet:0', source: 'meta', scope: '*', kind: 'limiting' },
  ]);
});

test('an app shell with no text is flagged as needing JavaScript', () => {
  const html = '<!doctype html><html><head><title>App</title></head><body><div id="root"></div><noscript>You need to enable JavaScript to run this app.</noscript><script src="/main.js"></script></body></html>';
  assert.ok(looksLikeAppShell(html));
  const p = analyzePage({ url: 'u', finalUrl: 'u', status: 200, contentType: 'text/html', headers: {}, text: html, redirects: [] });
  assert.equal(p.textLevel, 'js');
  assert.equal(p.appShell, true);
  assert.equal(p.noscriptJs, true);
});

test('bot check pages are recognised', () => {
  assert.ok(detectChallenge({ status: 403, headers: { 'cf-mitigated': 'challenge' }, text: '' }));
  assert.ok(detectChallenge({ status: 503, headers: {}, contentType: 'text/html', text: '<html><head><title>Just a moment...</title></head></html>' }));
  assert.ok(!detectChallenge({ status: 200, headers: {}, contentType: 'text/html', text: '<title>Home</title>' }));
});
