# ai-crawler-check

Check whether a site's `robots.txt` lets AI crawlers in, and whether its `llms.txt` follows the [llmstxt.org](https://llmstxt.org/) format.

One command, no dependencies, no API keys. Report in English or Spanish, or JSON for scripts.

```bash
npx @crispykraken/ai-crawler-check example.com
```

## Why

AI companies now send several kinds of bots: some collect content to train models, some index pages for AI search, and some fetch a page live because a person asked the assistant a question. Blocking one does not block the others, and a single misplaced `User-agent` line can block (or allow) far more than intended.

This tool reads a site's `robots.txt` the way a crawler would and tells you, crawler by crawler, what is allowed and which rule decided it.

## What it checks

**robots.txt**

- For 22 known AI crawler tokens (OpenAI, Anthropic, Google, Apple, Perplexity, Meta, Amazon, Mistral, DuckDuckGo, Common Crawl, ByteDance): allowed or blocked at `/` and at any path you choose.
- The exact rule that decided each answer, with its line number, and whether it came from the crawler's own group or the `*` group.
- What a missing file (`4xx`) or a server error (`5xx`, `429`) means for crawlers, following [RFC 9309](https://www.rfc-editor.org/rfc/rfc9309).
- Common mistakes: an HTML page served as `robots.txt`, rules placed before any `User-agent`, the wrong content type, a redirect to another host, a file over 500 KiB.
- `Content-Signal` lines (for example `search=yes, ai-train=no`) and sitemaps.

**llms.txt**

- Whether `/llms.txt` exists, or returns an HTML page instead (a common soft 404).
- The format from llmstxt.org: an H1 (the only required part), an optional summary blockquote, H2 sections with link lists in the form `- [name](url): notes`, and the optional `Base URL:` line.
- Whether `/llms-full.txt` exists (a common convention, not part of the proposal).

## Install

You need [Node.js](https://nodejs.org/) 18 or newer. There is nothing else to install.

Run it once, without installing:

```bash
npx @crispykraken/ai-crawler-check example.com
```

Or install it as a command you can use from any folder:

```bash
npm install -g @crispykraken/ai-crawler-check
ai-crawler-check example.com
```

From the source code:

```bash
git clone https://github.com/crispykraken/ai-crawler-check.git
cd ai-crawler-check
node bin/ai-crawler-check.js example.com
```

## Usage

```
ai-crawler-check <url-or-domain> [options]
ai-crawler-check --robots-file ./robots.txt [--path /blog/]

Options:
  --path <path>         Also check this path (default: the URL's path, if any)
  --json                Print the full result as JSON
  --lang <en|es>        Report language (default: en)
  --robots-file <file>  Test a local robots.txt instead of fetching one
  --no-llms             Skip the llms.txt check
  --timeout <ms>        Timeout per request (default: 10000)
  --user-agent <ua>     User-Agent header for the requests
  --no-color            Plain output without colors
```

Examples:

```bash
ai-crawler-check example.com
ai-crawler-check https://example.com/blog/my-post          # checks / and /blog/my-post
ai-crawler-check example.com --path /docs/ --lang es        # report in Spanish
ai-crawler-check example.com --json > result.json
ai-crawler-check --robots-file ./robots.txt --path /shop/   # test a draft before you deploy it
```

`robots.txt` applies per host, so `example.com` and `www.example.com` can have different files. Check the host you care about.

## Example output

Using the sample file in [`examples/robots.txt`](examples/robots.txt):

```
$ ai-crawler-check --robots-file examples/robots.txt --path /private/report

AI crawler check · examples/robots.txt
Path checked: /private/report

robots.txt  examples/robots.txt  local file  (3 groups, 1 sitemap)

Crawler               Vendor        Type           /          /private/report    Deciding rule
GPTBot                OpenAI        Training       BLOCKED    BLOCKED            Disallow: / (line 4, own group)
OAI-SearchBot         OpenAI        AI search      allowed    allowed            Allow: / (line 12, * group)
ChatGPT-User          OpenAI        User fetch     allowed    allowed            Allow: / (line 12, * group)
ClaudeBot             Anthropic     Training       allowed    BLOCKED            Disallow: /private/ (line 7, own group)
Claude-SearchBot      Anthropic     AI search      allowed    allowed            Allow: / (line 12, * group)
...
CCBot                 Common Crawl  Training       BLOCKED    BLOCKED            Disallow: / (line 4, own group)
Bytespider            ByteDance     Training       allowed    allowed            Allow: / (line 12, * group)

Summary
  Training crawlers:                2 of 9 blocked at / · 3 of 9 blocked at /private/report
  AI search crawlers:               0 of 7 blocked at / · 0 of 7 blocked at /private/report
  User-triggered fetchers:          0 of 6 blocked at / · 0 of 6 blocked at /private/report
  Vendors say these may not follow robots.txt: ChatGPT-User, Perplexity-User, meta-externalfetcher, Amzn-User
  Content signals:
    search=yes, ai-train=no  (User-agent: *, line 10)
```

A live check adds the llms.txt part:

```
llms.txt  https://example.com/llms.txt  found
  ✓ Starts with an H1: "Example"
  ✓ Has a summary blockquote (> ...)
  ✓ 2 H2 section(s)
  ✓ 14 link(s) in the format - [name](url)
llms-full.txt  404 not found
```

With `--json` you get the same data for scripts (shortened):

```json
{
  "origin": "https://example.com",
  "path": "/",
  "robots": { "status": 200, "state": "ok", "groups": 3, "warnings": [] },
  "crawlers": [
    {
      "token": "GPTBot",
      "vendor": "OpenAI",
      "category": "training",
      "robots": "yes",
      "root": { "allowed": false, "matchedBy": "self", "rule": { "type": "disallow", "pattern": "/", "line": 4 } }
    }
  ],
  "summary": { "training": { "total": 9, "blockedAtRoot": 2, "blockedAtPath": 2 } },
  "llms": { "found": true, "title": "Example", "linkCount": 14, "checks": [] }
}
```

## How the rules are applied

The matching follows RFC 9309 and Google's documented behavior:

- `User-agent` lines that follow each other form one group. Several groups for the same crawler are merged.
- A crawler uses its own group if one exists, and only otherwise the `*` group. A crawler with its own group ignores the `*` rules completely, even when its group only contains `Allow` lines.
- Tokens match whole and case-insensitively: `User-agent: Claude` does not apply to `ClaudeBot`.
- The longest matching rule wins. On a tie, `Allow` wins.
- `*` matches any characters and `$` anchors the end of the URL. An empty `Disallow:` allows everything.
- `/robots.txt` itself is always allowed.
- A `4xx` answer means there is no file, so everything is allowed. A `5xx` or `429` answer means crawlers should treat the whole site as blocked. If the request fails before any answer (DNS, timeout), the tool reports "not checked", because it can't tell whether the site or your own connection failed.

## The crawlers

Checked against each vendor's own documentation in December 2026. Vendors rename and add bots often.

| Token | Vendor | Type | Vendor says it follows robots.txt |
|---|---|---|---|
| GPTBot | [OpenAI](https://developers.openai.com/api/docs/bots) | Training | Yes |
| OAI-SearchBot | OpenAI | AI search | Yes |
| ChatGPT-User | OpenAI | User fetch | May not apply |
| ClaudeBot | [Anthropic](https://support.claude.com/en/articles/8896518) | Training | Yes |
| Claude-SearchBot | Anthropic | AI search | Yes |
| Claude-User | Anthropic | User fetch | Yes |
| Google-Extended | [Google](https://developers.google.com/crawling/docs/crawlers-fetchers/google-common-crawlers) | Training (token only) | Yes |
| Applebot-Extended | [Apple](https://support.apple.com/en-us/119829) | Training (token only) | Yes |
| PerplexityBot | [Perplexity](https://docs.perplexity.ai/docs/resources/perplexity-crawlers) | AI search | Yes |
| Perplexity-User | Perplexity | User fetch | Generally ignores it |
| meta-externalagent | [Meta](https://developers.facebook.com/docs/sharing/webmasters/web-crawlers) | Training | Not stated |
| meta-webindexer | Meta | AI search | Not stated |
| meta-externalfetcher | Meta | User fetch | May bypass it |
| Amazonbot | [Amazon](https://developer.amazon.com/amazonbot) | Training | Yes |
| Amzn-SearchBot | Amazon | AI search | Yes |
| Amzn-User | Amazon | User fetch | May not follow all rules |
| MistralAI-Training | [Mistral](https://docs.mistral.ai/robots) | Training | Yes |
| MistralAI-Index | Mistral | AI search | Not stated |
| MistralAI-User | Mistral | User fetch | Not stated |
| DuckAssistBot | [DuckDuckGo](https://duckduckgo.com/duckduckgo-help-pages/results/duckassistbot) | AI search | Yes |
| CCBot | [Common Crawl](https://commoncrawl.org/ccbot) | Training (open dataset) | Yes |
| Bytespider | ByteDance | Training | No official documentation |

`Google-Extended` and `Applebot-Extended` don't crawl anything themselves. They are robots.txt tokens that control whether content Google or Apple already crawled may be used for AI models. Blocking them does not remove a site from Google Search or Apple search.

The list lives in [`src/crawlers.js`](src/crawlers.js). Pull requests with a link to the vendor's documentation are welcome.

## Honest limits

- `robots.txt` is a request, not a lock. It says what you prefer, and only crawlers that choose to respect it will. Bots that ignore it, or that pretend to be a browser, are not affected. Blocking them needs server or firewall rules.
- Allowing AI crawlers does not mean any AI product will cite or mention a site. This tool checks access, not visibility.
- Several user-triggered fetchers may skip `robots.txt` by design, according to their own vendors.
- `llms.txt` is a proposal. Some AI tools read it, many crawlers don't, and no vendor promises to use it.
- The tool checks the rules as written. It does not check firewall or CDN bot blocking, `noindex`, `X-Robots-Tag`, or `nosnippet`, which can also limit AI products.
- It makes three requests per run (`/robots.txt`, `/llms.txt`, `/llms-full.txt`) with the User-Agent `ai-crawler-check/0.1`. It does not crawl the site.

## Use it from code

The core uses only `fetch` and `URL`, so it also runs in browsers and Cloudflare Workers.

```js
// npm install @crispykraken/ai-crawler-check
import { check } from '@crispykraken/ai-crawler-check';

const result = await check('example.com', { path: '/blog/' });
console.log(result.summary);
```

There are also lower-level helpers: `parseRobots(text)`, `checkCrawler(parsed, token, path)` and `analyzeLlms(text, url)`.

## Tests

```bash
npm test
```

## Roadmap

- Check whether the main content is visible without JavaScript.
- Check structured data (schema.org) and the sitemap.
- A small web version of the same checker.

## License

[MIT](LICENSE) © Diana Peñas
