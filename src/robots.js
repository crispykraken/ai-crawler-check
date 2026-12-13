// robots.txt parsing and matching, following RFC 9309 (the Robots
// Exclusion Protocol) and Google's documented behavior:
//   - user-agent lines that follow each other form one group
//   - groups that name the same crawler are merged
//   - a crawler with no group of its own falls back to the "*" group(s)
//   - the longest matching rule wins; on a tie, Allow wins
//   - "*" matches any run of characters, "$" anchors the end
//   - /robots.txt itself is always allowed

const UA_KEYS = new Set(['user-agent', 'useragent', 'user agent']);

export function parseRobots(text) {
  const groups = [];
  const sitemaps = [];
  const contentSignals = [];
  const warnings = [];
  let current = null;
  let inAgentRun = false;
  let ignoredRules = 0;

  const lines = String(text ?? '').replace(/^﻿/, '').split(/\r\n|\r|\n/);
  lines.forEach((raw, index) => {
    const lineNumber = index + 1;
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) return;
    const colon = line.indexOf(':');
    if (colon === -1) return; // not a record; crawlers ignore it
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();

    if (UA_KEYS.has(key)) {
      if (!current || !inAgentRun) {
        current = { agents: [], rules: [], line: lineNumber };
        groups.push(current);
      }
      current.agents.push(value);
      inAgentRun = true;
      return;
    }

    if (key === 'allow' || key === 'disallow') {
      if (!current) {
        ignoredRules += 1;
        return;
      }
      current.rules.push({ type: key, pattern: value, line: lineNumber });
      inAgentRun = false;
      return;
    }

    if (key === 'sitemap') {
      if (value) sitemaps.push(value);
      return;
    }

    if (key === 'content-signal') {
      contentSignals.push({
        value,
        agents: current ? [...current.agents] : [],
        line: lineNumber,
      });
      return;
    }
    // Other records (crawl-delay, host, ...) don't change grouping or
    // matching (RFC 9309, section 2.2.4).
  });

  if (ignoredRules > 0) warnings.push({ code: 'rules_before_user_agent', count: ignoredRules });
  return { groups, sitemaps, contentSignals, warnings };
}

// The product token of a user-agent line: "Googlebot/2.1" -> "googlebot".
export function agentToken(value) {
  const v = String(value).trim();
  if (v === '*') return '*';
  const m = v.match(/^[A-Za-z_-]+/);
  return m ? m[0].toLowerCase() : '';
}

export function selectGroup(parsed, crawlerToken) {
  const token = crawlerToken.toLowerCase();
  const own = parsed.groups.filter((g) => g.agents.some((a) => agentToken(a) === token));
  if (own.length) {
    return { matchedBy: 'self', rules: own.flatMap((g) => g.rules) };
  }
  const star = parsed.groups.filter((g) => g.agents.some((a) => agentToken(a) === '*'));
  if (star.length) {
    return { matchedBy: 'star', rules: star.flatMap((g) => g.rules) };
  }
  return { matchedBy: 'none', rules: [] };
}

export function normalizePath(path) {
  let p = String(path ?? '');
  if (!p) p = '/';
  // Percent-encode characters outside ASCII and upper-case existing escapes,
  // so "/caf%c3%a9" and "/café" compare equal.
  p = p.replace(/[^\x00-\x7F]/gu, (ch) => encodeURIComponent(ch));
  p = p.replace(/%[0-9a-fA-F]{2}/g, (m) => m.toUpperCase());
  return p;
}

const regexCache = new Map();

function patternToRegex(pattern) {
  if (regexCache.has(pattern)) return regexCache.get(pattern);
  let p = pattern.replace(/\*+/g, '*');
  let anchored = false;
  if (p.endsWith('$')) {
    anchored = true;
    p = p.slice(0, -1);
  }
  const body = p
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  const re = new RegExp('^' + body + (anchored ? '$' : ''));
  regexCache.set(pattern, re);
  return re;
}

export function ruleMatches(pattern, path) {
  return patternToRegex(normalizePath(pattern)).test(normalizePath(path));
}

// Returns { allowed, rule } where rule is the rule that decided, or null.
export function evaluate(rules, path) {
  const target = normalizePath(path);
  if (target === '/robots.txt') return { allowed: true, rule: null };
  let best = null;
  let bestLength = -1;
  for (const rule of rules) {
    if (!rule.pattern) continue; // an empty Disallow or Allow is a no-op
    const pattern = normalizePath(rule.pattern);
    if (!patternToRegex(pattern).test(target)) continue;
    const length = pattern.length;
    if (
      length > bestLength ||
      (length === bestLength && rule.type === 'allow' && best.type === 'disallow')
    ) {
      best = rule;
      bestLength = length;
    }
  }
  return { allowed: !best || best.type === 'allow', rule: best };
}

// Decide for one crawler and one path.
export function checkCrawler(parsed, crawlerToken, path) {
  const group = selectGroup(parsed, crawlerToken);
  const { allowed, rule } = evaluate(group.rules, path);
  return { allowed, matchedBy: group.matchedBy, rule };
}
