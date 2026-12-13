# ai-crawler-check

Check whether a site's `robots.txt` lets AI crawlers in, whether its `llms.txt` follows the [llmstxt.org](https://llmstxt.org/) format, what the page itself tells crawlers, and whether a firewall blocks AI bots that `robots.txt` allows.

One command, no dependencies, no API keys. Report in English or Spanish, or JSON for scripts.

```bash
npx @crispykraken/ai-crawler-check example.com
```

## Why

AI companies now send several kinds of bots: some collect content to train models, some index pages for AI search, and some fetch a page live because a person asked the assistant a question. Blocking one does not block the others, and a single misplaced `User-agent` line can block (or allow) far more than intended.

This tool reads a site's `robots.txt` the way a crawler would and tells you, crawler by crawler, what is allowed and which rule decided it.

`robots.txt` is not the only thing that keeps AI crawlers out, so it also looks at the page itself (meta tags, the `X-Robots-Tag` header, text that needs JavaScript) and, if you ask, at the firewall: a CDN or hosting rule can block a bot that `robots.txt` allows.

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

**The page**

- Robots meta tags and the `X-Robots-Tag` header, for all bots and for named bots (`googlebot`, `GPTBot` and the others): `noindex`, `none`, `nosnippet` and `max-snippet:0`, which keep a page out of search results and Google's AI features, and the unofficial `noai` and `noimageai`.
- How many words a crawler can read without running JavaScript. Many AI crawlers don't run JavaScript, so a page that builds its text in the browser can look almost empty to them. It also flags an empty app container (`#root`, `#__next`) and a `<noscript>` notice asking for JavaScript.

**Firewall test** (with `--firewall`)

- Asks for the page as a normal browser and then as 8 AI bots (GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, PerplexityBot, meta-externalagent, CCBot, Bytespider), one at a time.
- Shows which bots get the same page, a block (`403` and similar), a bot check page (for example Cloudflare's "Just a moment..."), a `429` (too many requests, which can be the firewall or plain rate limiting), or a different answer.
- Points out bots that `robots.txt` allows but the server blocks. That usually means a firewall, CDN or hosting rule, such as Cloudflare's AI bot blocking, is overriding `robots.txt`.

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
  --no-page             Skip the page check (meta robots, X-Robots-Tag, text)
  --firewall            Also ask for the page as 8 AI bots and compare
  --full                List every crawler, not only those with own rules
  --timeout <ms>        Timeout per request (default: 10000)
  --user-agent <ua>     User-Agent header for the requests
  --no-color            Plain output without colors
```

Examples:

```bash
ai-crawler-check example.com
ai-crawler-check https://example.com/blog/my-post          # checks / and /blog/my-post
ai-crawler-check example.com --path /docs/ --lang es        # report in Spanish
ai-crawler-check example.com --firewall                     # also test the firewall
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
ClaudeBot             Anthropic     Training       allowed    BLOCKED            Disallow: /private/ (line 7, own group)
CCBot                 Common Crawl  Training       BLOCKED    BLOCKED            Disallow: / (line 4, own group)
The other 19 crawlers: allowed · /private/report: allowed  (Allow: / (line 12, * group))
  add --full to list them one by one

Summary
  Training crawlers:                2 of 9 blocked at / · 3 of 9 blocked at /private/report
  AI search crawlers:               0 of 7 blocked at / · 0 of 7 blocked at /private/report
  User-triggered fetchers:          0 of 6 blocked at / · 0 of 6 blocked at /private/report
  Vendors say these may not follow robots.txt: ChatGPT-User, Perplexity-User, meta-externalfetcher, Amzn-User
  Content signals:
    search=yes, ai-train=no  (User-agent: *, line 10)
```

A live check adds the llms.txt and page parts, and the firewall test when you ask for it:

```
llms.txt  https://example.com/llms.txt  found
  ✓ Starts with an H1: "Example"
  ✓ Has a summary blockquote (> ...)
  ✓ 2 H2 section(s)
  ✓ 14 link(s) in the format - [name](url)
llms-full.txt  404 not found

Page  https://example.com/  200
  Title: Example
  ✗ X-Robots-Tag: nosnippet (googlebot) · Google shows no text from the page, and says this also keeps it out of AI Overviews and AI Mode
  ✓ Text visible without JavaScript: 812 words

Firewall test  https://example.com/  (browser: 200)
  GPTBot                403   BLOCKED by the server · robots.txt allows it
  OAI-SearchBot         200   same as a browser
  ChatGPT-User          200   same as a browser
  ClaudeBot             403   BOT CHECK page · robots.txt allows it
  PerplexityBot         200   same as a browser
  meta-externalagent    200   same as a browser
  CCBot                 200   same as a browser
  Bytespider            403   BLOCKED by the server · robots.txt allows it
  3 of 8 bots blocked or sent to a bot check by the server
  ! 3 of them are allowed by robots.txt, so the block comes from the server or firewall, not from robots.txt.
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
  "llms": { "found": true, "title": "Example", "linkCount": 14, "checks": [] },
  "page": { "status": 200, "words": 812, "textLevel": "ok", "directives": [] },
  "firewall": { "conclusive": true, "bots": [{ "token": "GPTBot", "status": 403, "verdict": "blocked", "robotsAllowed": true }] }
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
- The firewall test is a clue, not proof. The requests come from your own connection with the bots' User-Agent strings, not from the vendors' servers. Some firewalls also check the real bot's IP address, so the real crawler can get a different answer in either direction. If the site already stops a normal browser request from your connection, the test can't compare anything and says so.
- The page check reads the raw HTML, the way a crawler that doesn't run JavaScript does. Meta tags that JavaScript adds later are not seen. The word count is a rough guide, not a quality score.
- Support for robots meta tags varies by vendor. Google documents `noindex`, `nosnippet` and `max-snippet` for its AI features; other AI vendors mostly don't say.
- Requests per run: `/robots.txt`, `/llms.txt` and `/llms-full.txt` with the User-Agent `ai-crawler-check/0.2`, and the page itself with a normal desktop browser User-Agent. `--firewall` adds 8 more requests to the page, one second apart. It does not crawl the site.

## Use it from code

The core uses only `fetch` and `URL`, so it also runs in browsers and Cloudflare Workers.

```js
// npm install @crispykraken/ai-crawler-check
import { check } from '@crispykraken/ai-crawler-check';

const result = await check('example.com', { path: '/blog/' });
console.log(result.summary);
```

`check` takes the same options as the command line: `path`, `firewall`, `skipPage`, `skipLlms`, `timeoutMs` and `userAgent`.

There are also lower-level helpers: `parseRobots(text)`, `checkCrawler(parsed, token, path)`, `analyzeLlms(text, url)`, `parseMetaRobots(html)`, `parseXRobotsTag(value)` and `visibleText(html)`.

## Tests

```bash
npm test
```

## Roadmap

- Check structured data (schema.org) and the sitemap.
- Check several sites at once, with CSV output.
- A small web version of the same checker.

## License

[MIT](LICENSE) © Diana Peñas · [DidiFlash](https://didiflash.com)
