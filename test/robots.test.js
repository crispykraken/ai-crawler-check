import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRobots, checkCrawler, evaluate, agentToken, normalizePath } from '../src/robots.js';

const allowed = (txt, ua, path) => checkCrawler(parseRobots(txt), ua, path).allowed;
const rules = (...pairs) => pairs.map(([type, pattern], i) => ({ type, pattern, line: i + 1 }));

test('longest match wins (Google examples)', () => {
  assert.equal(evaluate(rules(['allow', '/p'], ['disallow', '/']), '/page').allowed, true);
  assert.equal(evaluate(rules(['allow', '/page'], ['disallow', '/*.htm']), '/page.htm').allowed, false);
  assert.equal(evaluate(rules(['allow', '/$'], ['disallow', '/']), '/').allowed, true);
  assert.equal(evaluate(rules(['allow', '/$'], ['disallow', '/']), '/page.htm').allowed, false);
});

test('on a tie, Allow wins', () => {
  assert.equal(evaluate(rules(['allow', '/folder'], ['disallow', '/folder']), '/folder/page').allowed, true);
  assert.equal(evaluate(rules(['allow', '/page'], ['disallow', '/*.ph']), '/page.php5').allowed, true);
});

test('wildcards and end anchor', () => {
  const r = rules(['disallow', '/*.php$']);
  assert.equal(evaluate(r, '/index.php').allowed, false);
  assert.equal(evaluate(r, '/index.php?x=1').allowed, true);
  assert.equal(evaluate(r, '/folder/any.php').allowed, false);
  assert.equal(evaluate(rules(['disallow', '/fish*']), '/fishheads/yummy.html').allowed, false);
  assert.equal(evaluate(rules(['disallow', '/fish']), '/Fish.asp').allowed, true, 'paths are case-sensitive');
  assert.equal(evaluate(rules(['disallow', '/*?']), '/page?q=1').allowed, false);
  assert.equal(evaluate(rules(['disallow', '/a.b']), '/aXb').allowed, true, 'dot is literal');
});

test('empty Disallow allows everything', () => {
  assert.equal(allowed('User-agent: *\nDisallow:\n', 'GPTBot', '/'), true);
});

test('robots.txt itself is always allowed', () => {
  assert.equal(allowed('User-agent: *\nDisallow: /\n', 'GPTBot', '/robots.txt'), true);
});

test('user-agent matching is case-insensitive and ignores version suffixes', () => {
  assert.equal(agentToken('GPTBot/1.1'), 'gptbot');
  assert.equal(allowed('User-agent: gptbot/1.1\nDisallow: /\n', 'GPTBot', '/'), false);
  assert.equal(allowed('USER-AGENT: GPTBOT\nDISALLOW: /\n', 'GPTBot', '/'), false);
});

test('a token must match whole, not as a prefix', () => {
  // "Claude" must not catch ClaudeBot, and ClaudeBot must not catch Claude-User
  assert.equal(allowed('User-agent: Claude\nDisallow: /\n', 'ClaudeBot', '/'), true);
  assert.equal(allowed('User-agent: ClaudeBot\nDisallow: /\n', 'Claude-User', '/'), true);
});

test('a crawler with its own group ignores the * group', () => {
  const txt = 'User-agent: GPTBot\nAllow: /\n\nUser-agent: *\nDisallow: /\n';
  assert.equal(allowed(txt, 'GPTBot', '/'), true);
  assert.equal(allowed(txt, 'ClaudeBot', '/'), false);
  const d = checkCrawler(parseRobots(txt), 'ClaudeBot', '/');
  assert.equal(d.matchedBy, 'star');
  assert.equal(d.rule.line, 5);
});

test('no matching group and no * group means allowed', () => {
  const d = checkCrawler(parseRobots('User-agent: Googlebot\nDisallow: /\n'), 'GPTBot', '/');
  assert.equal(d.allowed, true);
  assert.equal(d.matchedBy, 'none');
});

test('consecutive user-agent lines share one group', () => {
  const txt = 'User-agent: GPTBot\nUser-agent: CCBot\nDisallow: /\n';
  assert.equal(allowed(txt, 'GPTBot', '/'), false);
  assert.equal(allowed(txt, 'CCBot', '/'), false);
});

test('groups for the same crawler are merged', () => {
  const txt = 'User-agent: GPTBot\nDisallow: /a/\n\nUser-agent: *\nDisallow: /\n\nUser-agent: GPTBot\nDisallow: /b/\n';
  assert.equal(allowed(txt, 'GPTBot', '/a/x'), false);
  assert.equal(allowed(txt, 'GPTBot', '/b/x'), false);
  assert.equal(allowed(txt, 'GPTBot', '/c/x'), true);
});

test('crawl-delay and sitemap lines do not split a group', () => {
  const txt = 'User-agent: GPTBot\nCrawl-delay: 5\nUser-agent: CCBot\nSitemap: https://e.com/s.xml\nDisallow: /\n';
  const p = parseRobots(txt);
  assert.equal(p.groups.length, 1);
  assert.equal(allowed(txt, 'GPTBot', '/'), false);
  assert.deepEqual(p.sitemaps, ['https://e.com/s.xml']);
});

test('comments, BOM, CRLF and blank lines are handled', () => {
  const txt = '﻿# hello\r\nUser-agent: GPTBot # the OpenAI one\r\n\r\nDisallow: /x # no\r\n';
  assert.equal(allowed(txt, 'GPTBot', '/x/y'), false);
  assert.equal(allowed(txt, 'GPTBot', '/y'), true);
});

test('rules before any user-agent are ignored and reported', () => {
  const p = parseRobots('Disallow: /\nUser-agent: *\nAllow: /\n');
  assert.equal(p.warnings[0].code, 'rules_before_user_agent');
  assert.equal(checkCrawler(p, 'GPTBot', '/').allowed, true);
});

test('percent-encoding is compared consistently', () => {
  assert.equal(normalizePath('/caf%c3%a9'), '/caf%C3%A9');
  assert.equal(normalizePath('/café'), '/caf%C3%A9');
  assert.equal(evaluate(rules(['disallow', '/café']), '/caf%c3%a9/menu').allowed, false);
});

test('Content-Signal lines are collected with their group', () => {
  const p = parseRobots('User-agent: *\nContent-Signal: search=yes, ai-train=no\nAllow: /\n');
  assert.deepEqual(p.contentSignals, [{ value: 'search=yes, ai-train=no', agents: ['*'], line: 2 }]);
});
