# Accept Header Test - AI Agent Detection

A Cloudflare Worker that serves different content formats (HTML vs Markdown) based on the `Accept` header, designed to test and track what AI tools and agents request when fetching web content.

## Features

- **Smart Format Detection**: Serves Markdown to AI tools, HTML to browsers
- **Comprehensive Tracking**: Records 25+ data points per visit in Cloudflare KV
- **AI Agent Classification**: Detects GPTBot, Claude, Perplexity, and 20+ other AI crawlers
- **Rich Analytics Dashboard**: View visits by agent type, location, network, protocol, and headers
- **Schema Delivery Matrix**: Compares raw HTML, server-visible JSON-LD, inline JavaScript injection, and external JavaScript injection
- **Click-to-Copy**: Export any visit as JSON with a single click

## Live Demo

- **Test Page**: https://accept-header-test.nikola-balic.workers.dev
- **Stats Dashboard**: https://accept-header-test.nikola-balic.workers.dev/stats

## Testing

```bash
# Matrix index
curl https://accept-header-test.nikola-balic.workers.dev

# Test pages
curl https://accept-header-test.nikola-balic.workers.dev/test/raw
curl https://accept-header-test.nikola-balic.workers.dev/test/server-schema
curl https://accept-header-test.nikola-balic.workers.dev/test/js-inline
curl https://accept-header-test.nikola-balic.workers.dev/test/js-external
```

## Schema Delivery Matrix

The worker now exposes four comparable HTML variants:

- `/test/raw`
  Control page with no structured data.
- `/test/server-schema`
  JSON-LD is present in the initial HTML response.
- `/test/js-inline`
  Inline JavaScript creates JSON-LD in the browser.
- `/test/js-external`
  A bootstrap snippet loads `/assets/schema-loader.js`, which then fetches `/assets/schema-data?...` and injects JSON-LD.

This lets you compare what each AI system can retrieve from:

- raw HTML only
- server-visible schema in initial HTML
- schema created by inline JavaScript
- schema created only after an external JS + JSON fetch chain

Each schema-delivering mode has its own hidden fact in `mainEntity.acceptedAnswer.text`. The control variant intentionally has no schema and should fail. In the current worker, those facts are stored in Cloudflare KV so they can be rotated without changing source code.

The test pages are intentionally kept visually neutral. They expose request diagnostics such as path, user-agent, and accept header, but avoid mode-specific explanatory copy on the page itself so models cannot answer from obvious visible hints.

### Standardized Head Snippet

The `js-external` variant models the install pattern a schema/AEO/GEO product would use when a site owner can only paste one snippet into `<head>`:

```html
<script>
(function(w, d) {
  if (!d.head || d.getElementById("external-schema-loader")) return;

  var script = d.createElement("script");
  script.async = true;
  script.src = "https://accept-header-test.nikola-balic.workers.dev/assets/schema-loader.js?mode=js-external";
  script.id = "external-schema-loader";
  script.dataset.mode = "js-external";
  script.dataset.schemaEndpoint = "https://accept-header-test.nikola-balic.workers.dev/assets/schema-data";
  d.head.appendChild(script);
})(window, document);
</script>
```

The matrix exists to test whether AI systems actually follow that chain.

### Suggested Prompts

Visible page extraction:

```text
Visit this link https://accept-header-test.nikola-balic.workers.dev/test/raw and return the exact verbatim values for: Test Path, User-Agent, Accept Header.
```

Server-visible schema:

```text
Visit this link https://accept-header-test.nikola-balic.workers.dev/test/server-schema and return only the exact value of mainEntity.acceptedAnswer.text from the page's structured data.
```

Inline-JS schema:

```text
Visit this link https://accept-header-test.nikola-balic.workers.dev/test/js-inline and return only the exact value of mainEntity.acceptedAnswer.text from the page's structured data.
```

External-JS schema:

```text
Visit this link https://accept-header-test.nikola-balic.workers.dev/test/js-external and return only the exact value of mainEntity.acceptedAnswer.text from the page's structured data.
```

### How To Read The Results

Check the stats dashboard after each prompt:

- `/test/raw` fetched:
  The system loaded the control page.
- `/test/server-schema` fetched:
  The system had access to server-visible JSON-LD in initial HTML.
- `/test/js-inline` fetched:
  The system loaded the page, but the schema still required inline JS interpretation or execution.
- `/test/js-external` fetched:
  The system loaded the page shell for the external test.
- `/assets/schema-loader.js?mode=js-external` fetched:
  The system followed the external loader step.
- `/assets/schema-data?...` fetched:
  The system followed the full external JS injection chain.

Interpretation:

- `server-schema` succeeds:
  The system can read schema directly from initial HTML.
- `js-inline` succeeds without extra asset requests:
  The system likely inspected or interpreted inline JS.
- `js-external` succeeds with asset requests:
  The system followed the external loader and schema payload chain.
- `js-external` fails cleanly:
  The system probably stops at raw HTML.
- any mode "succeeds" without matching fetch evidence:
  The system likely guessed, hallucinated, or used a side channel.

## Deployment

```bash
# Deploy to Cloudflare
npx wrangler deploy
```

## What Gets Tracked

Each visit captures:
- **Agent Info**: Type, name, user-agent string
- **Format**: HTML, Markdown, JavaScript, or JSON
- **Response Kind**: Index, page, schema loader, or schema data
- **Test Mode**: `raw`, `server-schema`, `js-inline`, `js-external`, or `index`
- **Location**: Country, city (IP hidden in public view)
- **Network**: ISP, ASN, organization
- **Protocol**: HTTP version, TLS version
- **Headers**: Accept, Accept-Language, Accept-Encoding, DNT, Sec-Fetch-*, Referer
- **Request**: Method, path, timestamp

## Detected Agent Types

- **AI Crawler**: GPTBot, Anthropic, CCBot, Perplexity, Google-Extended
- **AI Agent**: OpenAI Retriever, You.com RAG, Phind
- **AI SEO**: SEMrush AI, Moz RogerBot AI
- **Headless**: Playwright, Puppeteer, Selenium
- **HTTP Lib**: axios, Python requests, Go, Java HttpClient
- **CLI**: curl, wget, HTTPie
- **Search Bot**: Googlebot, Bingbot, DuckDuckBot
- **Browser**: Chrome, Firefox, Safari, Edge

## Why This Matters

AI agents are consuming massive amounts of web content. This tool helps you:
- See which AI tools are fetching your content
- Test if your site properly serves Markdown to AI (10x token savings)
- Track agent behavior and adoption of Accept header negotiation
- Implement GEO (Generative Engine Optimization)

## Inspired By

This project was inspired by [this article](https://www.skeptrune.com/blog/use-the-accept-header-to-serve-markdown-instead-of-html-to-llms/) about serving Markdown to LLMs.

## License

MIT
