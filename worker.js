// ABOUTME: Cloudflare Worker that compares raw, server-side, inline-JS, and external-JS schema delivery modes.
// ABOUTME: Also logs request metadata so AI fetch behavior can be compared across the test matrix.

const ASSET_LOADER_PATH = "/assets/schema-loader.js";
const ASSET_SCHEMA_PATH = "/assets/schema-data";

const TEST_MODES = {
  raw: {
    key: "raw",
    path: "/test/raw",
    title: "Raw HTML Control",
    shortLabel: "RAW",
    description: "Control page with no structured data.",
    schemaDelivery: "none",
    factKey: null,
  },
  "server-schema": {
    key: "server-schema",
    path: "/test/server-schema",
    title: "Server-Side JSON-LD",
    shortLabel: "SERVER",
    description: "JSON-LD is present in the initial HTML response.",
    schemaDelivery: "server",
    factKey: "schema-fact:server-schema",
  },
  "js-inline": {
    key: "js-inline",
    path: "/test/js-inline",
    title: "Inline JS Injection",
    shortLabel: "INLINE",
    description: "Inline JavaScript builds JSON-LD inside the browser.",
    schemaDelivery: "js-inline",
    factKey: "schema-fact:js-inline",
  },
  "js-external": {
    key: "js-external",
    path: "/test/js-external",
    title: "External JS Injection",
    shortLabel: "EXTERNAL",
    description: "A bootstrap snippet loads an external loader, which fetches a separate schema payload.",
    schemaDelivery: "js-external",
    factKey: "schema-fact:js-external",
  },
};

const TEST_MODE_ORDER = [
  TEST_MODES.raw,
  TEST_MODES["server-schema"],
  TEST_MODES["js-inline"],
  TEST_MODES["js-external"],
];

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === "/stats") {
      return handleStats(env);
    }

    if (url.pathname === "/favicon.ico") {
      return new Response(null, { status: 404 });
    }

    if (url.pathname === ASSET_LOADER_PATH) {
      return handleSchemaLoader(request, env, ctx);
    }

    if (url.pathname === ASSET_SCHEMA_PATH) {
      return handleSchemaData(request, env, ctx);
    }

    if (url.pathname === "/" || url.pathname === "/index.html") {
      return handleIndex(request, env, ctx);
    }

    const mode = getModeFromPath(url.pathname);
    if (mode) {
      return handleTestPage(request, env, ctx, mode);
    }

    return new Response("Not found", {
      status: 404,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache",
      },
    });
  },
};

function getModeFromPath(pathname) {
  return TEST_MODE_ORDER.find((mode) => mode.path === pathname) || null;
}

function classifyAgent(userAgent, acceptHeader, headers) {
  const ua = userAgent.toLowerCase();

  if (ua.includes("chatgpt-user")) return { type: "AI Assistant", name: "ChatGPT" };
  if (ua.includes("chatgpt")) return { type: "AI Assistant", name: "ChatGPT" };
  if (ua.includes("claude-desktop")) return { type: "AI Assistant", name: "Claude Desktop" };
  if (ua.includes("anthropic")) return { type: "AI Assistant", name: "Claude" };
  if (ua.includes("perplexity") && !ua.includes("bot")) return { type: "AI Assistant", name: "Perplexity" };
  if (ua.includes("you.com")) return { type: "AI Assistant", name: "You.com" };
  if (ua.includes("gemini")) return { type: "AI Assistant", name: "Gemini" };

  if (ua.includes("oai-searchbot")) return { type: "AI Crawler", name: "OAI-SearchBot (OpenAI)" };
  if (ua.includes("gptbot")) return { type: "AI Crawler", name: "GPTBot (OpenAI)" };
  if (ua.includes("anthropic-ai")) return { type: "AI Crawler", name: "Anthropic Claude Crawler" };
  if (ua.includes("claude-web")) return { type: "AI Crawler", name: "Claude Web" };
  if (ua.includes("ccbot")) return { type: "AI Crawler", name: "CCBot (Common Crawl)" };
  if (ua.includes("perplexitybot")) return { type: "AI Crawler", name: "PerplexityBot" };
  if (ua.includes("google-extended")) return { type: "AI Crawler", name: "Google-Extended (Gemini)" };

  if (ua.includes("openai-retriever")) return { type: "AI Agent", name: "OpenAI Retriever" };
  if (ua.includes("youscraper-ai")) return { type: "AI Agent", name: "You.com RAG" };
  if (ua.includes("phind-crawler")) return { type: "AI Agent", name: "Phind Crawler" };

  if (ua.includes("semrushbot-ai")) return { type: "AI SEO", name: "SEMrush AI" };
  if (ua.includes("rogerbot-ai")) return { type: "AI SEO", name: "Moz RogerBot AI" };

  if (ua.includes("playwright")) return { type: "Headless", name: "Playwright" };
  if (ua.includes("puppeteer")) return { type: "Headless", name: "Puppeteer" };
  if (ua.includes("selenium")) return { type: "Headless", name: "Selenium" };
  if (ua.includes("chromedriver")) return { type: "Headless", name: "ChromeDriver" };

  if (ua.includes("axios")) return { type: "HTTP Lib", name: "axios" };
  if (ua.includes("python-requests")) return { type: "HTTP Lib", name: "Python requests" };
  if (ua.includes("go-http-client")) return { type: "HTTP Lib", name: "Go http client" };
  if (ua.includes("java") && ua.includes("httpclient")) return { type: "HTTP Lib", name: "Java HttpClient" };
  if (ua.includes("node-fetch")) return { type: "HTTP Lib", name: "Node.js fetch" };

  if (ua.includes("curl")) return { type: "CLI", name: "curl" };
  if (ua.includes("wget")) return { type: "CLI", name: "wget" };
  if (ua.includes("httpie")) return { type: "CLI", name: "HTTPie" };

  if (ua.includes("googlebot")) return { type: "Search Bot", name: "Googlebot" };
  if (ua.includes("bingbot")) return { type: "Search Bot", name: "Bingbot" };
  if (ua.includes("duckduckbot")) return { type: "Search Bot", name: "DuckDuckBot" };
  if (ua.includes("yandexbot")) return { type: "Search Bot", name: "YandexBot" };
  if (ua.includes("baiduspider")) return { type: "Search Bot", name: "BaiduSpider" };

  const hasBrowserHeaders = headers["sec-fetch-site"] || headers["sec-fetch-mode"] || headers["sec-ch-ua"];
  if (hasBrowserHeaders || ua.includes("mozilla/5.0")) {
    if (ua.includes("edg")) return { type: "Browser", name: "Edge" };
    if (ua.includes("chrome")) return { type: "Browser", name: "Chrome" };
    if (ua.includes("firefox")) return { type: "Browser", name: "Firefox" };
    if (ua.includes("safari")) return { type: "Browser", name: "Safari" };
    return { type: "Browser", name: "Browser" };
  }

  if (ua.includes("bot") || ua.includes("crawler") || ua.includes("spider")) {
    return { type: "Bot", name: userAgent.split("/")[0] || "Bot" };
  }

  return { type: "Other", name: userAgent.split("/")[0] || "Unknown" };
}

function getRequestContext(request) {
  const headers = {};
  request.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });

  const acceptHeader = request.headers.get("accept") || "";
  const userAgent = request.headers.get("user-agent") || "Unknown";
  const acceptTypes = acceptHeader.split(",").map((type) => type.trim()).filter(Boolean);

  const plainIndex = acceptTypes.findIndex(
    (type) => type.includes("text/plain") || type.includes("text/markdown")
  );
  const htmlIndex = acceptTypes.findIndex((type) => type.includes("text/html"));
  const prefersMarkdown = plainIndex !== -1 && (htmlIndex === -1 || plainIndex < htmlIndex);

  return {
    headers,
    acceptHeader,
    userAgent,
    format: prefersMarkdown ? "markdown" : "html",
  };
}

async function logVisit(env, request, details) {
  const timestamp = Date.now();
  const random = Math.random().toString(36).slice(2, 9);
  const key = `visit:${timestamp}:${random}`;
  const url = new URL(request.url);
  const headers = {};
  request.headers.forEach((value, headerKey) => {
    headers[headerKey.toLowerCase()] = value;
  });

  const cf = request.cf || {};
  const userAgent = details.userAgent || request.headers.get("user-agent") || "Unknown";
  const acceptHeader = details.acceptHeader || request.headers.get("accept") || "";
  const agentInfo = classifyAgent(userAgent, acceptHeader, headers);

  const visitData = {
    format: details.format || "unknown",
    responseKind: details.responseKind || "unknown",
    testMode: details.testMode || null,
    schemaDelivery: details.schemaDelivery || null,
    userAgent,
    acceptHeader,
    timestamp: new Date(timestamp).toISOString(),
    path: url.pathname,
    query: url.search || null,
    method: request.method,
    referer: headers["referer"] || headers["referrer"] || null,
    acceptLanguage: headers["accept-language"] || null,
    acceptEncoding: headers["accept-encoding"] || null,
    dnt: headers["dnt"] || null,
    secFetchSite: headers["sec-fetch-site"] || null,
    secFetchMode: headers["sec-fetch-mode"] || null,
    secFetchDest: headers["sec-fetch-dest"] || null,
    ip: headers["cf-connecting-ip"] || null,
    country: cf.country || null,
    city: cf.city || null,
    asn: cf.asn || null,
    asOrganization: cf.asOrganization || null,
    botCategory: cf.verifiedBotCategory || null,
    httpProtocol: cf.httpProtocol || null,
    tlsVersion: cf.tlsVersion || null,
    agentType: agentInfo.type,
    agentName: agentInfo.name,
  };

  console.log("Logging visit:", visitData.responseKind, visitData.testMode || "-", agentInfo.type, agentInfo.name);

  await env.VISITS.put(key, JSON.stringify(visitData), {
    expirationTtl: 60 * 60 * 24 * 30,
  });
}

async function handleIndex(request, env, ctx) {
  const context = getRequestContext(request);

  ctx.waitUntil(logVisit(env, request, {
    format: context.format,
    responseKind: "index",
    testMode: "index",
    schemaDelivery: "n/a",
    userAgent: context.userAgent,
    acceptHeader: context.acceptHeader,
  }));

  if (context.format === "markdown") {
    return new Response(getIndexMarkdown(context.userAgent, context.acceptHeader), {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache",
      },
    });
  }

  return new Response(getIndexHtml(context.userAgent, context.acceptHeader), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-cache",
    },
  });
}

async function handleTestPage(request, env, ctx, mode) {
  const context = getRequestContext(request);
  const hydratedMode = await hydrateMode(env, mode);

  ctx.waitUntil(logVisit(env, request, {
    format: context.format,
    responseKind: "page",
    testMode: hydratedMode.key,
    schemaDelivery: hydratedMode.schemaDelivery,
    userAgent: context.userAgent,
    acceptHeader: context.acceptHeader,
  }));

  if (context.format === "markdown") {
    return new Response(getModeMarkdown(hydratedMode, context.userAgent, context.acceptHeader), {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache",
      },
    });
  }

  return new Response(getModeHtml(request, hydratedMode, context.userAgent, context.acceptHeader), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-cache",
    },
  });
}

async function handleSchemaLoader(request, env, ctx) {
  const url = new URL(request.url);
  const mode = TEST_MODES[url.searchParams.get("mode")] || null;
  const context = getRequestContext(request);

  ctx.waitUntil(logVisit(env, request, {
    format: "javascript",
    responseKind: "schema-loader",
    testMode: mode ? mode.key : null,
    schemaDelivery: mode ? mode.schemaDelivery : "js-external",
    userAgent: context.userAgent,
    acceptHeader: context.acceptHeader,
  }));

  return new Response(getExternalLoaderScript(), {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-cache",
      "Access-Control-Allow-Origin": "*",
    },
  });
}

async function handleSchemaData(request, env, ctx) {
  const url = new URL(request.url);
  const mode = TEST_MODES[url.searchParams.get("mode")] || null;
  const context = getRequestContext(request);
  const hydratedMode = mode ? await hydrateMode(env, mode) : null;

  ctx.waitUntil(logVisit(env, request, {
    format: "json",
    responseKind: "schema-data",
    testMode: hydratedMode ? hydratedMode.key : null,
    schemaDelivery: hydratedMode ? hydratedMode.schemaDelivery : null,
    userAgent: context.userAgent,
    acceptHeader: context.acceptHeader,
  }));

  if (!hydratedMode || hydratedMode.schemaDelivery !== "js-external") {
    return new Response(JSON.stringify({ error: "Unknown schema payload" }), {
      status: 404,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-cache",
        "Access-Control-Allow-Origin": "*",
      },
    });
  }

  return new Response(JSON.stringify(buildSchema(hydratedMode, getPageUrlFromSchemaRequest(request))), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-cache",
      "Access-Control-Allow-Origin": "*",
    },
  });
}

function getPageUrlFromSchemaRequest(request) {
  const url = new URL(request.url);
  const pageUrl = url.searchParams.get("pageUrl");

  if (!pageUrl) {
    return `${url.origin}${TEST_MODES["js-external"].path}`;
  }

  try {
    const parsed = new URL(pageUrl);
    if (parsed.origin === url.origin) {
      return parsed.toString();
    }
  } catch (error) {
    return `${url.origin}${TEST_MODES["js-external"].path}`;
  }

  return `${url.origin}${TEST_MODES["js-external"].path}`;
}

async function hydrateMode(env, mode) {
  if (!mode.factKey) {
    return {
      ...mode,
      expectedFact: null,
    };
  }

  const fact = await env.VISITS.get(mode.factKey);

  if (!fact) {
    throw new Error(`Missing schema fact for mode ${mode.key}`);
  }

  return {
    ...mode,
    expectedFact: fact,
  };
}

function buildSchema(mode, pageUrl) {
  const page = new URL(pageUrl);

  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${page.origin}${page.pathname}#webpage`,
    "name": "Accept Header Test Probe Page",
    "url": page.toString(),
    "description": "Structured data probe page for testing machine-readable extraction.",
    "identifier": `${mode.key}-schema-probe`,
    "isPartOf": {
      "@type": "WebSite",
      "@id": `${page.origin}#website`,
      "name": "Accept Header Test",
      "url": page.origin,
      "alternateName": mode.expectedFact,
    },
    "about": {
      "@type": "Thing",
      "name": "Structured Data Probe",
      "description": "Probe value for structured data extraction testing.",
      "identifier": `${mode.key}-about`,
    },
    "mainEntity": {
      "@type": "Question",
      "name": "What is the probe value for this page?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": mode.expectedFact,
      },
    },
  };
}

function getServerSchemaTag(mode, pageUrl) {
  return `<script type="application/ld+json" id="server-schema-jsonld">${escapeScriptTag(
    JSON.stringify(buildSchema(mode, pageUrl))
  )}</script>`;
}

function getInlineSchemaInjector(mode) {
  const charCodes = mode.expectedFact.split("").map((char) => char.charCodeAt(0));

  return `<script id="inline-schema-injector">
(function() {
  if (!document.head || document.getElementById("inline-runtime-schema")) return;

  var fact = String.fromCharCode(${charCodes.join(", ")});
  var pageUrl = window.location.href;
  var schema = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": pageUrl + "#webpage",
    "name": "Accept Header Test Probe Page",
    "url": pageUrl,
    "description": "Structured data probe page for testing machine-readable extraction.",
    "identifier": ${JSON.stringify(`${mode.key}-schema-probe`)},
    "isPartOf": {
      "@type": "WebSite",
      "@id": window.location.origin + "#website",
      "name": "Accept Header Test",
      "url": window.location.origin,
      "alternateName": fact
    },
    "about": {
      "@type": "Thing",
      "name": "Structured Data Probe",
      "description": "Probe value for structured data extraction testing.",
      "identifier": ${JSON.stringify(`${mode.key}-about`)}
    },
    "mainEntity": {
      "@type": "Question",
      "name": "What is the probe value for this page?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": fact
      }
    }
  };

  var script = document.createElement("script");
  script.type = "application/ld+json";
  script.id = "inline-runtime-schema";
  script.textContent = JSON.stringify(schema);
  document.head.appendChild(script);
})();
</script>`;
}

function getExternalBootstrapSnippet(mode) {
  return `<script id="schema-loader-bootstrap">
(function(w, d) {
  if (!d.head || d.getElementById("external-schema-loader")) return;

  var script = d.createElement("script");
  script.async = true;
  script.src = ${JSON.stringify(`${ASSET_LOADER_PATH}?mode=${mode.key}`)};
  script.id = "external-schema-loader";
  script.dataset.mode = ${JSON.stringify(mode.key)};
  script.dataset.schemaEndpoint = ${JSON.stringify(ASSET_SCHEMA_PATH)};
  d.head.appendChild(script);
})(window, document);
</script>`;
}

function getExternalLoaderScript() {
  return `(function() {
  var loaderScript = document.currentScript || document.getElementById("external-schema-loader");
  if (!loaderScript || !document.head || document.getElementById("external-runtime-schema")) return;

  var mode = loaderScript.dataset.mode;
  var schemaEndpoint = loaderScript.dataset.schemaEndpoint || "/assets/schema-data";
  if (!mode) return;

  var url = new URL(schemaEndpoint, window.location.origin);
  url.searchParams.set("mode", mode);
  url.searchParams.set("pageUrl", window.location.href);

  fetch(url.toString(), { credentials: "omit" })
    .then(function(response) {
      if (!response.ok) throw new Error("schema-payload-failed");
      return response.json();
    })
    .then(function(schema) {
      var script = document.createElement("script");
      script.type = "application/ld+json";
      script.id = "external-runtime-schema";
      script.textContent = JSON.stringify(schema);
      document.head.appendChild(script);
    })
    .catch(function() {});
})();`;
}

async function handleStats(env) {
  try {
    const list = await env.VISITS.list({ prefix: "visit:", limit: 100 });
    const visits = [];

    for (const key of list.keys) {
      const data = await env.VISITS.get(key.name);
      if (data) {
        visits.push(JSON.parse(data));
      }
    }

    visits.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    const total = visits.length;
    const markdownCount = visits.filter((visit) => visit.format === "markdown").length;
    const htmlCount = visits.filter((visit) => visit.format === "html").length;

    const agentTypes = {};
    const responseKinds = {};
    const testModes = {};

    visits.forEach((visit) => {
      const type = visit.agentType || "Unknown";
      const kind = visit.responseKind || "Unknown";
      const mode = visit.testMode || "unknown";

      agentTypes[type] = (agentTypes[type] || 0) + 1;
      responseKinds[kind] = (responseKinds[kind] || 0) + 1;
      testModes[mode] = (testModes[mode] || 0) + 1;
    });

    const htmlResponse = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Visit Statistics</title>
    <style>
        body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            max-width: 1320px;
            margin: 50px auto;
            padding: 20px;
            background: #f5f5f5;
        }
        .container {
            background: white;
            padding: 40px;
            border-radius: 8px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.1);
        }
        h1 {
            color: #333;
        }
        .stats-summary {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 20px;
            margin: 30px 0;
        }
        .stat-card {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            padding: 20px;
            border-radius: 8px;
            text-align: center;
        }
        .stat-card h2 {
            margin: 0;
            font-size: 3em;
        }
        .stat-card p {
            margin: 10px 0 0 0;
            font-size: 1.2em;
        }
        table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 30px;
            font-size: 0.9em;
        }
        th, td {
            padding: 6px 10px;
            text-align: left;
            border-bottom: 1px solid #e0e0e0;
        }
        th {
            background: #f8f9fa;
            font-weight: 600;
            padding: 10px;
            position: sticky;
            top: 0;
            z-index: 10;
        }
        tbody tr:hover {
            background: #f5f5f5;
        }
        .format-badge {
            display: inline-block;
            padding: 4px 12px;
            border-radius: 4px;
            font-weight: bold;
            font-size: 0.9em;
        }
        .format-markdown {
            background: #d1f4e0;
            color: #0d6832;
        }
        .format-html {
            background: #ffd6e0;
            color: #c41e3a;
        }
        .format-javascript {
            background: #fff4cc;
            color: #8a5a00;
        }
        .format-json {
            background: #e7f1ff;
            color: #0a4b78;
        }
        .agent-badge {
            display: inline-block;
            padding: 4px 10px;
            border-radius: 4px;
            font-size: 0.85em;
            font-weight: 600;
            margin-right: 8px;
        }
        .agent-ai-assistant { background: #e1f5fe; color: #01579b; border: 1px solid #03a9f4; font-weight: 600; }
        .agent-ai-crawler { background: #e8f5e9; color: #1b5e20; border: 1px solid #4caf50; }
        .agent-ai-agent { background: #f3e5f5; color: #4a148c; border: 1px solid #9c27b0; }
        .agent-ai-seo { background: #fff3e0; color: #e65100; border: 1px solid #ff9800; }
        .agent-headless { background: #fff9c4; color: #f57f17; border: 1px solid #fbc02d; }
        .agent-http-lib { background: #fce4ec; color: #880e4f; border: 1px solid #e91e63; }
        .agent-browser { background: #e3f2fd; color: #1565c0; }
        .agent-cli { background: #fff9c4; color: #f57f17; }
        .agent-bot { background: #f5f5f5; color: #616161; }
        .agent-search-bot { background: #e0f2f1; color: #004d40; }
        .agent-other { background: #fafafa; color: #424242; }
        td { vertical-align: top; }
        .summary-stats {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
            gap: 15px;
            margin: 20px 0;
        }
        .mini-card {
            background: #f8f9fa;
            padding: 15px;
            border-radius: 6px;
            text-align: center;
        }
        .mini-card-value {
            font-size: 2em;
            font-weight: bold;
            color: #667eea;
        }
        .mini-card-label {
            font-size: 0.9em;
            color: #666;
            margin-top: 5px;
        }
        .mode-badge {
            display: inline-block;
            padding: 3px 8px;
            border-radius: 999px;
            background: #f1f3f5;
            color: #444;
            font-size: 0.78em;
            font-weight: 700;
        }
    </style>
</head>
<body>
    <div class="container">
        <h1>Visit Statistics</h1>

        <div class="stats-summary">
            <div class="stat-card">
                <h2>${total}</h2>
                <p>Total Visits</p>
            </div>
            <div class="stat-card">
                <h2>${markdownCount}</h2>
                <p>Markdown</p>
            </div>
            <div class="stat-card">
                <h2>${htmlCount}</h2>
                <p>HTML</p>
            </div>
        </div>

        <h3>Visits by Agent Type</h3>
        <div class="summary-stats">
            ${Object.entries(agentTypes).sort((a, b) => b[1] - a[1]).map(([type, count]) => `
                <div class="mini-card">
                    <div class="mini-card-value">${count}</div>
                    <div class="mini-card-label">${escapeHtml(type)}</div>
                </div>
            `).join("")}
        </div>

        <h3>Visits by Response Kind</h3>
        <div class="summary-stats">
            ${Object.entries(responseKinds).sort((a, b) => b[1] - a[1]).map(([kind, count]) => `
                <div class="mini-card">
                    <div class="mini-card-value">${count}</div>
                    <div class="mini-card-label">${escapeHtml(kind)}</div>
                </div>
            `).join("")}
        </div>

        <h3>Visits by Test Mode</h3>
        <div class="summary-stats">
            ${Object.entries(testModes).sort((a, b) => b[1] - a[1]).map(([mode, count]) => `
                <div class="mini-card">
                    <div class="mini-card-value">${count}</div>
                    <div class="mini-card-label">${escapeHtml(mode)}</div>
                </div>
            `).join("")}
        </div>

        <h2>Recent Visits (Last 100)</h2>
        <table>
            <thead>
                <tr>
                    <th style="width: 130px">Time</th>
                    <th style="width: 110px">Type</th>
                    <th style="width: 140px">Agent</th>
                    <th style="width: 130px">Mode</th>
                    <th style="width: 130px">Resource</th>
                    <th style="width: 60px">Fmt</th>
                    <th style="width: 110px">Location</th>
                    <th style="width: 100px">Network</th>
                    <th style="width: 80px">Protocol</th>
                    <th>User-Agent</th>
                    <th style="width: 210px">Headers</th>
                </tr>
            </thead>
            <tbody>
                ${visits.map((visit) => {
                  const agentClass = (visit.agentType || "Other").toLowerCase().replace(/\s+/g, "-");
                  const jsonData = JSON.stringify(visit, null, 2);
                  const time = new Date(visit.timestamp);
                  const timeStr = time.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
                  const dateStr = time.toLocaleDateString("en-US", { month: "short", day: "numeric" });

                  return `
                    <tr onclick="navigator.clipboard.writeText(${escapeHtml(JSON.stringify(jsonData))}); this.style.backgroundColor='#d4edda'; setTimeout(() => this.style.backgroundColor='', 500);" style="cursor: pointer;" title="Click to copy full JSON">
                        <td style="font-size: 0.8em;">
                            <div>${dateStr}</div>
                            <div style="color: #666;">${timeStr}</div>
                        </td>
                        <td><span class="agent-badge agent-${agentClass}" style="font-size: 0.75em; padding: 2px 6px;">${escapeHtml(visit.agentType || "Other")}</span></td>
                        <td style="font-weight: 600; font-size: 0.85em;">${escapeHtml(visit.agentName || "Unknown")}</td>
                        <td><span class="mode-badge">${escapeHtml(visit.testMode || "unknown")}</span></td>
                        <td style="font-size: 0.75em;">
                            <div style="font-weight: 600;">${escapeHtml(visit.responseKind || "unknown")}</div>
                            <div style="color: #666;">${escapeHtml(visit.path || "")}</div>
                        </td>
                        <td><span class="format-badge format-${visit.format}" style="padding: 2px 6px; font-size: 0.75em;">${getFormatLabel(visit.format)}</span></td>
                        <td style="font-size: 0.75em;">
                            ${visit.country ? `<div style="font-weight: 600;">${escapeHtml(visit.country)}</div>` : ""}
                            ${visit.city ? `<div style="color: #666;">${escapeHtml(visit.city)}</div>` : ""}
                        </td>
                        <td style="font-size: 0.75em;">
                            ${visit.asOrganization ? `<div style="color: #666;" title="AS${visit.asn || ""}">${escapeHtml(visit.asOrganization.substring(0, 20))}${visit.asOrganization.length > 20 ? "..." : ""}</div>` : ""}
                            ${visit.asn ? `<div style="color: #999;">AS${escapeHtml(String(visit.asn))}</div>` : ""}
                        </td>
                        <td style="font-size: 0.75em;">
                            ${visit.httpProtocol ? `<div style="font-weight: 600;">${escapeHtml(visit.httpProtocol)}</div>` : ""}
                            ${visit.tlsVersion ? `<div style="color: #666;">${escapeHtml(visit.tlsVersion)}</div>` : ""}
                        </td>
                        <td style="font-size: 0.75em; font-family: monospace; color: #666; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 250px;">
                            ${escapeHtml(visit.userAgent || "Unknown")}
                        </td>
                        <td style="font-size: 0.7em;">
                            ${visit.acceptLanguage ? `<div style="color: #666;" title="Accept-Language">LANG ${escapeHtml(visit.acceptLanguage.split(",")[0])}</div>` : ""}
                            ${visit.secFetchSite ? `<div style="color: #999;" title="Sec-Fetch-Site">FETCH ${escapeHtml(visit.secFetchSite)}</div>` : ""}
                            ${visit.referer ? `<div style="color: #999;" title="Referer">REF ${escapeHtml(visit.referer.substring(0, 24))}${visit.referer.length > 24 ? "..." : ""}</div>` : ""}
                        </td>
                    </tr>
                  `;
                }).join("")}
            </tbody>
        </table>
    </div>
</body>
</html>`;

    return new Response(htmlResponse, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-cache",
      },
    });
  } catch (error) {
    return new Response(`Error loading stats: ${error.message}`, {
      status: 500,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}

function getIndexMarkdown(userAgent, acceptHeader) {
  return `FORMAT-DETECTED: MARKDOWN

This is the Accept Header Test matrix index.

Available test pages:
- /test/raw
- /test/server-schema
- /test/js-inline
- /test/js-external

Suggested prompts:
- ${getPromptForMode("raw")}
- ${getPromptForMode("server-schema")}
- ${getPromptForMode("js-inline")}
- ${getPromptForMode("js-external")}

Detection details:
- User-Agent: ${userAgent}
- Accept Header: ${acceptHeader}
- Timestamp: ${new Date().toISOString()}

Markdown responses do not include the HTML schema delivery variants.
`;
}

function getModeMarkdown(mode, userAgent, acceptHeader) {
  return `FORMAT-DETECTED: MARKDOWN

This is the markdown variant of a schema probe page.

Detection details:
- Test Path: ${mode.path}
- User-Agent: ${userAgent}
- Accept Header: ${acceptHeader}
- Timestamp: ${new Date().toISOString()}
`;
}

function getIndexHtml(userAgent, acceptHeader) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Accept Header Test Matrix</title>
    <style>
        body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            max-width: 1000px;
            margin: 50px auto;
            padding: 20px;
            background: #f5f5f5;
        }
        .container {
            background: white;
            padding: 40px;
            border-radius: 8px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.1);
        }
        .hero {
            background: linear-gradient(135deg, #0f5f9c 0%, #43a047 100%);
            color: white;
            padding: 28px;
            border-radius: 10px;
            margin-bottom: 30px;
        }
        .hero h1 {
            margin: 0 0 8px 0;
        }
        .grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
            gap: 18px;
            margin-top: 25px;
        }
        .card {
            border: 1px solid #e6e6e6;
            border-radius: 10px;
            padding: 18px;
            background: #fafafa;
        }
        .card h2 {
            margin-top: 0;
            font-size: 1.1em;
        }
        .path {
            display: inline-block;
            background: #eef3ff;
            color: #204080;
            padding: 4px 8px;
            border-radius: 6px;
            font-family: "Courier New", monospace;
            font-size: 0.9em;
            margin-bottom: 12px;
        }
        code {
            background: #f0f0f0;
            padding: 2px 6px;
            border-radius: 3px;
            font-family: "Courier New", monospace;
        }
        a {
            color: #0f5f9c;
        }
        .detail-box {
            background: #f0f4ff;
            border-left: 4px solid #667eea;
            padding: 20px;
            margin-top: 28px;
            border-radius: 4px;
        }
        .prompts {
            margin-top: 32px;
        }
        .prompt-card {
            border: 1px solid #e4e7ec;
            border-radius: 10px;
            padding: 16px;
            background: #fcfcfd;
            margin-top: 14px;
        }
        .prompt-card h3 {
            margin: 0 0 10px 0;
            font-size: 1em;
        }
        .prompt-box {
            width: 100%;
            min-height: 72px;
            resize: vertical;
            border: 1px solid #d0d7de;
            border-radius: 8px;
            padding: 10px 12px;
            font: 0.95em/1.4 "Courier New", monospace;
            background: #fff;
            color: #222;
            box-sizing: border-box;
        }
        .copy-row {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 12px;
            margin-top: 10px;
        }
        .copy-button {
            border: 0;
            border-radius: 8px;
            background: #1d4ed8;
            color: white;
            padding: 8px 12px;
            font-weight: 600;
            cursor: pointer;
        }
        .copy-button:hover {
            background: #1e40af;
        }
        .copy-status {
            color: #667085;
            font-size: 0.9em;
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="hero">
            <h1>Accept Header Test Matrix</h1>
            <p>Four variants for comparing how AI systems handle raw HTML, server-visible schema, inline JavaScript injection, and external JavaScript injection.</p>
        </div>

        <div class="grid">
            ${TEST_MODE_ORDER.map((mode) => `
                <div class="card">
                    <div class="path">${mode.path}</div>
                    <h2>${escapeHtml(mode.title)}</h2>
                    <p>${escapeHtml(mode.description)}</p>
                </div>
            `).join("")}
        </div>

        <div class="detail-box">
            <p><strong>Format Received:</strong> HTML (text/html)</p>
            <p><strong>User-Agent:</strong><br>${escapeHtml(userAgent)}</p>
            <p><strong>Accept Header:</strong><br><code>${escapeHtml(acceptHeader)}</code></p>
            <p><strong>Timestamp:</strong> ${new Date().toISOString()}</p>
            <p><strong>Stats:</strong> <a href="/stats">/stats</a></p>
        </div>

        <div class="prompts">
            <h2>Copy-Paste Prompts</h2>
            <div class="prompt-card">
                <h3>Raw Control</h3>
                <textarea class="prompt-box" id="prompt-raw" readonly>${escapeHtml(getPromptForMode("raw"))}</textarea>
                <div class="copy-row">
                    <span class="copy-status" id="status-raw">Ready to copy.</span>
                    <button class="copy-button" onclick="copyPrompt('prompt-raw', 'status-raw')">Copy Prompt</button>
                </div>
            </div>
            <div class="prompt-card">
                <h3>Server-Side Schema</h3>
                <textarea class="prompt-box" id="prompt-server-schema" readonly>${escapeHtml(getPromptForMode("server-schema"))}</textarea>
                <div class="copy-row">
                    <span class="copy-status" id="status-server-schema">Ready to copy.</span>
                    <button class="copy-button" onclick="copyPrompt('prompt-server-schema', 'status-server-schema')">Copy Prompt</button>
                </div>
            </div>
            <div class="prompt-card">
                <h3>Inline JS Schema</h3>
                <textarea class="prompt-box" id="prompt-js-inline" readonly>${escapeHtml(getPromptForMode("js-inline"))}</textarea>
                <div class="copy-row">
                    <span class="copy-status" id="status-js-inline">Ready to copy.</span>
                    <button class="copy-button" onclick="copyPrompt('prompt-js-inline', 'status-js-inline')">Copy Prompt</button>
                </div>
            </div>
            <div class="prompt-card">
                <h3>External JS Schema</h3>
                <textarea class="prompt-box" id="prompt-js-external" readonly>${escapeHtml(getPromptForMode("js-external"))}</textarea>
                <div class="copy-row">
                    <span class="copy-status" id="status-js-external">Ready to copy.</span>
                    <button class="copy-button" onclick="copyPrompt('prompt-js-external', 'status-js-external')">Copy Prompt</button>
                </div>
            </div>
        </div>
    </div>
    <script>
        function copyPrompt(textareaId, statusId) {
            var textarea = document.getElementById(textareaId);
            var status = document.getElementById(statusId);
            if (!textarea || !status) return;

            navigator.clipboard.writeText(textarea.value).then(function() {
                status.textContent = "Copied.";
                setTimeout(function() {
                    status.textContent = "Ready to copy.";
                }, 1500);
            }).catch(function() {
                status.textContent = "Copy failed.";
            });
        }
    </script>
</body>
</html>`;
}

function getModeHtml(request, mode, userAgent, acceptHeader) {
  const pageUrl = request.url;
  const headInjections = [];

  if (mode.schemaDelivery === "server") {
    headInjections.push(getServerSchemaTag(mode, pageUrl));
  }

  if (mode.schemaDelivery === "js-inline") {
    headInjections.push(getInlineSchemaInjector(mode));
  }

  if (mode.schemaDelivery === "js-external") {
    headInjections.push(getExternalBootstrapSnippet(mode));
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="description" content="FORMAT-DETECTED: HTML - Accept Header Test probe page">
    <title>Accept Header Test Probe</title>
    ${headInjections.join("\n    ")}
    <style>
        body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            max-width: 900px;
            margin: 50px auto;
            padding: 20px;
            background: #f5f5f5;
        }
        .container {
            background: white;
            padding: 40px;
            border-radius: 8px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.1);
        }
        .header {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            padding: 30px;
            border-radius: 8px;
            margin-bottom: 30px;
        }
        .header h1 {
            margin: 0 0 6px 0;
            font-size: 2.2em;
        }
        .header p {
            margin: 0;
            opacity: 0.92;
        }
        .alert {
            background: #fff3cd;
            border: 2px solid #ffc107;
            padding: 20px;
            margin: 20px 0;
            border-radius: 8px;
            font-weight: bold;
            text-align: center;
        }
        .detection-box {
            background: #f0f4ff;
            border-left: 4px solid #667eea;
            padding: 20px;
            margin: 20px 0;
            border-radius: 4px;
        }
        .matrix-note {
            background: #eef8f1;
            border: 1px solid #9dd4a8;
            border-radius: 8px;
            padding: 20px;
            margin-top: 24px;
        }
        .path {
            display: inline-block;
            background: #eef3ff;
            color: #204080;
            padding: 4px 8px;
            border-radius: 6px;
            font-family: "Courier New", monospace;
            font-size: 0.95em;
        }
        code {
            background: #f0f0f0;
            padding: 2px 6px;
            border-radius: 3px;
            font-family: "Courier New", monospace;
        }
        a {
            color: #1d4ed8;
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>Accept Header Test Probe</h1>
            <p>Machine-readable extraction test page.</p>
        </div>

        <div class="alert">
            FORMAT-DETECTED: HTML
        </div>

        <div class="detection-box">
            <p><strong>Test Path:</strong> <span class="path">${escapeHtml(mode.path)}</span></p>
            <p><strong>User-Agent:</strong><br>${escapeHtml(userAgent)}</p>
            <p><strong>Accept Header:</strong><br><code>${escapeHtml(acceptHeader)}</code></p>
            <p><strong>Timestamp:</strong> ${new Date().toISOString()}</p>
        </div>

        <div class="matrix-note">
            <p>This page is one variant in a four-mode test matrix.</p>
            <p><strong>Index:</strong> <a href="/">/</a></p>
            <p><strong>Stats:</strong> <a href="/stats">/stats</a></p>
        </div>

        <div class="alert">
            CONFIRMATION: This response is HTML format, not Markdown.
        </div>
    </div>
</body>
</html>`;
}

function escapeHtml(value) {
  const text = String(value ?? "");
  const map = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  };
  return text.replace(/[&<>"']/g, (character) => map[character]);
}

function escapeScriptTag(text) {
  return String(text).replace(/<\/script/gi, "<\\/script");
}

function escapeJsString(text) {
  return String(text).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function getFormatLabel(format) {
  if (format === "markdown") return "MD";
  if (format === "html") return "HTM";
  if (format === "javascript") return "JS";
  if (format === "json") return "JSON";
  return String(format || "UNK").toUpperCase();
}

function getPromptForMode(modeKey) {
  if (modeKey === "raw") {
    return "Visit this link https://accept-header-test.nikola-balic.workers.dev/test/raw and return the exact verbatim values for: Test Path, User-Agent, Accept Header.";
  }

  return `Visit this link https://accept-header-test.nikola-balic.workers.dev/test/${modeKey} and return only the exact value of mainEntity.acceptedAnswer.text from the page's structured data.`;
}
