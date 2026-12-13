import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeLlms } from '../src/llms.js';

const level = (res, id) => res.checks.find((c) => c.id === id)?.level;

test('a well-formed llms.txt passes', () => {
  const txt = [
    '# Example Studio',
    '',
    '> Technical SEO consulting.',
    '',
    'Some details about the site.',
    '',
    '## Services',
    '',
    '- [Technical SEO](https://example.com/technical-seo/): audits and fixes',
    '- [Keyword research](/keyword-research/)',
    '',
    '## Optional',
    '',
    '- [About](https://example.com/about/)',
  ].join('\n');
  const r = analyzeLlms(txt, 'https://example.com/llms.txt');
  assert.equal(r.title, 'Example Studio');
  assert.equal(r.summary, 'Technical SEO consulting.');
  assert.equal(level(r, 'h1'), 'pass');
  assert.equal(level(r, 'summary'), 'pass');
  assert.equal(r.sections.length, 2);
  assert.equal(r.linkCount, 3);
  assert.equal(r.sections[0].links[1].resolved, 'https://example.com/keyword-research/');
  assert.equal(r.checks.some((c) => c.level === 'fail' || c.level === 'warn'), false);
});

test('a missing H1 fails', () => {
  const r = analyzeLlms('## Docs\n- [A](/a)\n', 'https://example.com/llms.txt');
  assert.equal(level(r, 'h1'), 'fail');
});

test('an empty file fails', () => {
  assert.equal(level(analyzeLlms('\n\n', 'https://e.com/llms.txt'), 'empty'), 'fail');
});

test('list items without a markdown link are reported', () => {
  const r = analyzeLlms('# Site\n\n## Pages\n- About us\n- [Blog](/blog/)\n', 'https://e.com/llms.txt');
  assert.equal(level(r, 'bad_items'), 'warn');
  assert.equal(r.linkCount, 1);
});

test('extra H1s and empty sections are warnings', () => {
  const r = analyzeLlms('# One\n# Two\n\n## Empty\n\n## Full\n- [A](/a)\n', 'https://e.com/llms.txt');
  assert.equal(level(r, 'h1_count'), 'warn');
  assert.equal(level(r, 'empty_sections'), 'warn');
});

test('the Base URL line changes how relative links resolve', () => {
  const r = analyzeLlms('# Site\nBase URL: https://docs.e.com/v2\n\n## Docs\n- [Start](start.md)\n', 'https://e.com/llms.txt');
  assert.equal(r.baseUrlLine, 'https://docs.e.com/v2');
  assert.equal(r.sections[0].links[0].resolved, 'https://docs.e.com/v2/start.md');
});

test('no H2 sections is a warning, not a failure', () => {
  const r = analyzeLlms('# Site\n\n> Just a summary.\n', 'https://e.com/llms.txt');
  assert.equal(level(r, 'sections'), 'warn');
  assert.equal(level(r, 'h1'), 'pass');
});
