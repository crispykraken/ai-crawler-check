// Firewall test: ask for the same page as a browser and as several AI
// crawlers, and compare the answers. A firewall or CDN that blocks a bot its
// robots.txt allows shows up here.
//
// This is a clue, not proof: the requests come from your own connection, not
// from the vendors' servers. Some firewalls also check the bot's real IP
// address, so the real crawler can get a different answer in either direction.

import { fetchText, ACCEPT_HTML } from './fetch.js';
import { detectChallenge, visibleText, countWords, isHtmlResponse } from './page.js';

// User-Agent strings modeled on each vendor's published format. Firewalls
// match on the bot's name in the string, not on the exact version.
export const BOT_AGENTS = [
  { token: 'GPTBot', userAgent: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.3; +https://openai.com/gptbot' },
  { token: 'OAI-SearchBot', userAgent: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.3; +https://openai.com/searchbot' },
  { token: 'ChatGPT-User', userAgent: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot' },
  { token: 'ClaudeBot', userAgent: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)' },
  { token: 'PerplexityBot', userAgent: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)' },
  { token: 'meta-externalagent', userAgent: 'meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)' },
  { token: 'CCBot', userAgent: 'CCBot/2.0 (https://commoncrawl.org/faq/)' },
  { token: 'Bytespider', userAgent: 'Mozilla/5.0 (Linux; Android 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 (compatible; Bytespider; spider-feedback@bytedance.com)' },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function wordsOf(res) {
  if (res.status == null || !isHtmlResponse(res)) return null;
  return countWords(visibleText(res.text));
}

function samePlace(a, b) {
  try {
    const ua = new URL(a);
    const ub = new URL(b);
    return ua.host === ub.host && ua.pathname.replace(/\/$/, '') === ub.pathname.replace(/\/$/, '');
  } catch { return a === b; }
}

export function classify(baseline, res) {
  if (res.status == null) return 'error';
  if (detectChallenge(res)) return 'challenge';
  if (res.status === 429) return 'limited';
  if (res.status >= 400) return 'blocked';
  if (res.status >= 200 && res.status < 300) {
    if (!samePlace(baseline.finalUrl, res.finalUrl)) return 'different';
    const bw = baseline.words;
    const w = wordsOf(res);
    if (bw != null && bw >= 30 && w != null && w < bw * 0.25) return 'different';
    return 'same';
  }
  return 'different';
}

// baselineRes is the page fetched with a browser User-Agent.
// robotsAllowed maps a crawler token to true/false/null for this path.
export async function firewallTest(url, baselineRes, options = {}) {
  const { timeoutMs, fetchImpl, delayMs = 1000, robotsAllowed = {}, agents = BOT_AGENTS } = options;
  const baseline = {
    status: baselineRes.status,
    error: baselineRes.error || null,
    finalUrl: baselineRes.finalUrl,
    challenge: detectChallenge(baselineRes),
    words: wordsOf(baselineRes),
  };
  const ok = baseline.status != null && baseline.status >= 200 && baseline.status < 300 && !baseline.challenge;
  const out = { url, baseline, conclusive: ok, bots: [] };
  if (!ok) return out;

  for (let i = 0; i < agents.length; i += 1) {
    const a = agents[i];
    if (i > 0 && delayMs > 0) await sleep(delayMs);
    const res = await fetchText(url, { userAgent: a.userAgent, accept: ACCEPT_HTML, timeoutMs, fetchImpl, maxBytes: 512 * 1024 });
    out.bots.push({
      token: a.token,
      userAgent: a.userAgent,
      status: res.status,
      error: res.error || null,
      finalUrl: res.finalUrl,
      words: wordsOf(res),
      verdict: classify(baseline, res),
      robotsAllowed: robotsAllowed[a.token] ?? null,
    });
  }
  return out;
}
