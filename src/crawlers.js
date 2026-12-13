// Known AI crawler tokens, checked against each vendor's own documentation.
// Last verified: 2026-12-12. Vendors rename and add bots often: send a pull
// request if a token changes.
//
// category:
//   training - collects content that may train AI models (or, for
//              Google-Extended and Applebot-Extended, controls whether
//              already crawled content may be used for that)
//   search   - indexes content for an AI search or answer product
//   user     - fetches a page live because a person asked the assistant to
//
// robots: what the vendor says about robots.txt for this token
//   "yes"     - the vendor says it follows robots.txt
//   "partial" - the vendor says it may not follow every rule
//   "no"      - the vendor says it generally ignores or may bypass robots.txt
//   "unknown" - the vendor does not say, or has no public documentation

export const CRAWLERS = [
  // OpenAI
  { token: 'GPTBot', vendor: 'OpenAI', category: 'training', robots: 'yes',
    docs: 'https://developers.openai.com/api/docs/bots' },
  { token: 'OAI-SearchBot', vendor: 'OpenAI', category: 'search', robots: 'yes',
    docs: 'https://developers.openai.com/api/docs/bots' },
  { token: 'ChatGPT-User', vendor: 'OpenAI', category: 'user', robots: 'partial',
    docs: 'https://developers.openai.com/api/docs/bots' },

  // Anthropic
  { token: 'ClaudeBot', vendor: 'Anthropic', category: 'training', robots: 'yes',
    docs: 'https://support.claude.com/en/articles/8896518' },
  { token: 'Claude-SearchBot', vendor: 'Anthropic', category: 'search', robots: 'yes',
    docs: 'https://support.claude.com/en/articles/8896518' },
  { token: 'Claude-User', vendor: 'Anthropic', category: 'user', robots: 'yes',
    docs: 'https://support.claude.com/en/articles/8896518' },

  // Google (robots.txt token only: it has no crawler of its own)
  { token: 'Google-Extended', vendor: 'Google', category: 'training', robots: 'yes',
    docs: 'https://developers.google.com/crawling/docs/crawlers-fetchers/google-common-crawlers' },

  // Apple (robots.txt token only: it governs use of Applebot's data)
  { token: 'Applebot-Extended', vendor: 'Apple', category: 'training', robots: 'yes',
    docs: 'https://support.apple.com/en-us/119829' },

  // Perplexity
  { token: 'PerplexityBot', vendor: 'Perplexity', category: 'search', robots: 'yes',
    docs: 'https://docs.perplexity.ai/docs/resources/perplexity-crawlers' },
  { token: 'Perplexity-User', vendor: 'Perplexity', category: 'user', robots: 'no',
    docs: 'https://docs.perplexity.ai/docs/resources/perplexity-crawlers' },

  // Meta
  { token: 'meta-externalagent', vendor: 'Meta', category: 'training', robots: 'unknown',
    docs: 'https://developers.facebook.com/docs/sharing/webmasters/web-crawlers' },
  { token: 'meta-webindexer', vendor: 'Meta', category: 'search', robots: 'unknown',
    docs: 'https://developers.facebook.com/docs/sharing/webmasters/web-crawlers' },
  { token: 'meta-externalfetcher', vendor: 'Meta', category: 'user', robots: 'no',
    docs: 'https://developers.facebook.com/docs/sharing/webmasters/web-crawlers' },

  // Amazon
  { token: 'Amazonbot', vendor: 'Amazon', category: 'training', robots: 'yes',
    docs: 'https://developer.amazon.com/amazonbot' },
  { token: 'Amzn-SearchBot', vendor: 'Amazon', category: 'search', robots: 'yes',
    docs: 'https://developer.amazon.com/amazonbot' },
  { token: 'Amzn-User', vendor: 'Amazon', category: 'user', robots: 'partial',
    docs: 'https://developer.amazon.com/amazonbot' },

  // Mistral
  { token: 'MistralAI-Training', vendor: 'Mistral', category: 'training', robots: 'yes',
    docs: 'https://docs.mistral.ai/robots' },
  { token: 'MistralAI-Index', vendor: 'Mistral', category: 'search', robots: 'unknown',
    docs: 'https://docs.mistral.ai/robots' },
  { token: 'MistralAI-User', vendor: 'Mistral', category: 'user', robots: 'unknown',
    docs: 'https://docs.mistral.ai/robots' },

  // DuckDuckGo
  { token: 'DuckAssistBot', vendor: 'DuckDuckGo', category: 'search', robots: 'yes',
    docs: 'https://duckduckgo.com/duckduckgo-help-pages/results/duckassistbot' },

  // Common Crawl (open dataset widely used to train AI models)
  { token: 'CCBot', vendor: 'Common Crawl', category: 'training', robots: 'yes',
    docs: 'https://commoncrawl.org/ccbot' },

  // ByteDance (no official vendor documentation found)
  { token: 'Bytespider', vendor: 'ByteDance', category: 'training', robots: 'unknown',
    docs: null },
];

export const CATEGORIES = ['training', 'search', 'user'];
