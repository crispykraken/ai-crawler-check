# Changelog

## 0.2.0

- Page check: reads the robots meta tags and the `X-Robots-Tag` header (`noindex`, `nosnippet`, `max-snippet:0`, the unofficial `noai` and `noimageai`, and the same for named bots), and counts the words a crawler can read without running JavaScript. Flags empty app containers and `<noscript>` notices.
- Firewall test (`--firewall`): asks for the page as a browser and as 8 AI bots, and shows which ones the server blocks or sends to a bot check page, and whether robots.txt allows them. A `429` answer is shown apart, since it can be plain rate limiting.
- Shorter report: crawlers without their own robots.txt rules share one line. `--full` lists them all.
- New options: `--firewall`, `--no-page`, `--full`.
- Fixed the wording of the Spanish closing note.

## 0.1.0

- Published on npm as `@crispykraken/ai-crawler-check`.
- First version: robots.txt check for 22 AI crawler tokens (root and any path, with the deciding rule), llms.txt format check, llms-full.txt presence, English and Spanish reports, JSON output, local robots.txt testing.
