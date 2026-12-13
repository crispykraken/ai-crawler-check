// llms.txt checks, following the format at https://llmstxt.org/:
//   1. an H1 with the site or project name (the only required part)
//   2. optionally a blockquote with a short summary
//   3. optionally a "Base URL:" line and free text (no H1/H2 there)
//   4. zero or more H2 sections, each a markdown list of links:
//      - [name](url): optional notes

const LINK_ITEM = /^[-*+]\s+\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)\s*(?::\s*(.*))?$/;

export function analyzeLlms(text, baseUrl) {
  const checks = [];
  const lines = String(text ?? '').replace(/^﻿/, '').split(/\r\n|\r|\n/);
  const result = {
    title: null,
    summary: null,
    baseUrlLine: null,
    sections: [],
    linkCount: 0,
    checks,
  };

  const firstIndex = lines.findIndex((l) => l.trim() !== '');
  if (firstIndex === -1) {
    checks.push({ id: 'empty', level: 'fail' });
    return result;
  }

  const first = lines[firstIndex].trim();
  if (/^#\s+\S/.test(first)) {
    result.title = first.replace(/^#\s+/, '').trim();
    checks.push({ id: 'h1', level: 'pass', title: result.title });
  } else {
    checks.push({ id: 'h1', level: 'fail' });
  }

  const h1Count = lines.filter((l) => /^#\s+\S/.test(l.trim())).length;
  if (h1Count > 1) checks.push({ id: 'h1_count', level: 'warn', count: h1Count });

  // Summary blockquote: first non-empty line after the H1.
  const afterH1 = lines.slice(firstIndex + 1).findIndex((l) => l.trim() !== '');
  const summaryLine = afterH1 === -1 ? null : lines[firstIndex + 1 + afterH1].trim();
  if (summaryLine && summaryLine.startsWith('>')) {
    result.summary = summaryLine.replace(/^>\s?/, '').trim();
    checks.push({ id: 'summary', level: 'pass' });
  } else {
    checks.push({ id: 'summary', level: 'info' });
  }

  let base = baseUrl;
  let section = null;
  let badItems = 0;
  let badUrls = 0;

  for (let i = firstIndex + 1; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line) continue;

    const baseMatch = !section && line.match(/^Base URL:\s*(\S+)$/i);
    if (baseMatch) {
      result.baseUrlLine = baseMatch[1];
      try {
        base = new URL(baseMatch[1].endsWith('/') ? baseMatch[1] : baseMatch[1] + '/').href;
      } catch {
        checks.push({ id: 'base_url', level: 'warn', value: baseMatch[1] });
      }
      continue;
    }

    if (/^##\s+\S/.test(line) && !/^###/.test(line)) {
      section = { title: line.replace(/^##\s+/, '').trim(), links: [], line: i + 1 };
      result.sections.push(section);
      continue;
    }

    if (section && /^[-*+]\s+/.test(line)) {
      const m = line.match(LINK_ITEM);
      if (!m) {
        badItems += 1;
        continue;
      }
      let resolved = null;
      try {
        resolved = new URL(m[2], base).href;
      } catch {
        badUrls += 1;
      }
      section.links.push({ name: m[1], url: m[2], resolved, notes: m[3] || null });
      result.linkCount += 1;
    }
  }

  if (result.sections.length === 0) {
    checks.push({ id: 'sections', level: 'warn', count: 0 });
  } else {
    checks.push({ id: 'sections', level: 'pass', count: result.sections.length });
    const empty = result.sections.filter((s) => s.links.length === 0).length;
    if (empty) checks.push({ id: 'empty_sections', level: 'warn', count: empty });
  }
  if (result.linkCount > 0) checks.push({ id: 'links', level: 'pass', count: result.linkCount });
  if (badItems) checks.push({ id: 'bad_items', level: 'warn', count: badItems });
  if (badUrls) checks.push({ id: 'bad_urls', level: 'warn', count: badUrls });

  return result;
}
