#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { check, VERSION } from '../src/index.js';
import { renderText } from '../src/report.js';

const HELP = `ai-crawler-check ${VERSION}

Check whether a site's robots.txt lets AI crawlers in, whether its
llms.txt follows the llmstxt.org format, what the page itself tells
crawlers, and (with --firewall) whether the server blocks AI bots.

Usage:
  ai-crawler-check <url-or-domain> [options]
  ai-crawler-check --robots-file ./robots.txt [--path /blog/]

Options:
  --path <path>         Also check this path (default: the URL's path, if any)
  --json                Print the full result as JSON
  --lang <en|es>        Report language (default: en)
  --robots-file <file>  Test a local robots.txt instead of fetching one
  --no-llms             Skip the llms.txt check
  --no-page             Skip the page check (meta robots, X-Robots-Tag, text)
  --firewall            Also ask for the page as 8 AI bots and compare
  --full                List every crawler, not only those with own rules
  --timeout <ms>        Timeout per request (default: 10000)
  --user-agent <ua>     User-Agent header for the requests
  --no-color            Plain output without colors
  -v, --version         Show the version
  -h, --help            Show this help

Examples:
  ai-crawler-check example.com
  ai-crawler-check https://example.com/blog/post --lang es
  ai-crawler-check example.com --path /docs/ --json
  ai-crawler-check example.com --firewall
`;

function parseArgs(argv) {
  const opts = { lang: 'en', color: true, llms: true, page: true };
  const positional = [];
  const needsValue = new Set(['--path', '--lang', '--robots-file', '--timeout', '--user-agent']);
  for (let i = 0; i < argv.length; i += 1) {
    let arg = argv[i];
    let value;
    if (arg.startsWith('--') && arg.includes('=')) {
      [arg, value] = [arg.slice(0, arg.indexOf('=')), arg.slice(arg.indexOf('=') + 1)];
    }
    if (needsValue.has(arg) && value === undefined) {
      value = argv[i + 1];
      i += 1;
      if (value === undefined) throw new Error(`${arg} needs a value`);
    }
    switch (arg) {
      case '-h': case '--help': opts.help = true; break;
      case '-v': case '--version': opts.version = true; break;
      case '--json': opts.json = true; break;
      case '--no-color': opts.color = false; break;
      case '--no-llms': opts.llms = false; break;
      case '--no-page': opts.page = false; break;
      case '--firewall': opts.firewall = true; break;
      case '--full': opts.full = true; break;
      case '--path': opts.path = value.startsWith('/') ? value : '/' + value; break;
      case '--lang':
        if (!['en', 'es'].includes(value)) throw new Error('--lang must be en or es');
        opts.lang = value;
        break;
      case '--robots-file': opts.robotsFile = value; break;
      case '--timeout':
        opts.timeoutMs = Number(value);
        if (!Number.isFinite(opts.timeoutMs) || opts.timeoutMs <= 0) throw new Error('--timeout must be a number of milliseconds');
        break;
      case '--user-agent': opts.userAgent = value; break;
      default:
        if (arg.startsWith('-')) throw new Error(`Unknown option: ${arg}`);
        positional.push(arg);
    }
  }
  if (opts.firewall && !opts.page) throw new Error('--firewall needs the page check, so it can\'t be used with --no-page');
  opts.target = positional[0];
  return opts;
}

async function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`${err.message}\n\nRun ai-crawler-check --help for usage.`);
    process.exit(2);
  }
  if (opts.help) { console.log(HELP); return; }
  if (opts.version) { console.log(VERSION); return; }
  if (!opts.target && !opts.robotsFile) { console.error(HELP); process.exit(2); }

  const checkOpts = {
    path: opts.path,
    timeoutMs: opts.timeoutMs,
    userAgent: opts.userAgent,
    skipLlms: !opts.llms,
    skipPage: !opts.page,
    firewall: !!opts.firewall,
  };
  if (opts.robotsFile) {
    checkOpts.robotsText = await readFile(opts.robotsFile, 'utf8');
    if (!opts.target) { checkOpts.skipLlms = true; checkOpts.skipPage = true; checkOpts.firewall = false; }
  }

  let result;
  try {
    result = await check(opts.target || 'local.invalid', checkOpts);
  } catch (err) {
    console.error(`Could not check that site: ${err.message}`);
    process.exit(1);
  }
  if (opts.robotsFile) result.robots.url = result.robots.finalUrl = opts.robotsFile;
  if (opts.robotsFile && !opts.target) result.origin = opts.robotsFile;

  if (opts.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    const color = opts.color && process.stdout.isTTY && !process.env.NO_COLOR;
    console.log(renderText(result, { lang: opts.lang, color, full: !!opts.full }));
  }
}

main();
