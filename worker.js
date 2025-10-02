// ABOUTME: Cloudflare Worker that serves HTML or Markdown based on Accept header
// ABOUTME: Also displays the User-Agent to identify which AI tool made the request

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // Stats endpoint - don't log this visit
    if (url.pathname === '/stats') {
      return handleStats(env);
    }

    // Ignore favicon requests
    if (url.pathname === '/favicon.ico') {
      return new Response(null, { status: 404 });
    }

    const acceptHeader = request.headers.get("accept") || "";
    const userAgent = request.headers.get("user-agent") || "Unknown";

    const acceptTypes = acceptHeader.split(",").map(t => t.trim());

    const plainIndex = acceptTypes.findIndex(
      (t) => t.includes("text/plain") || t.includes("text/markdown")
    );
    const htmlIndex = acceptTypes.findIndex((t) => t.includes("text/html"));
    const prefersMarkdown =
      plainIndex !== -1 && (htmlIndex === -1 || plainIndex < htmlIndex);

    const format = prefersMarkdown ? "markdown" : "html";

    // Log visit to KV using waitUntil to ensure it completes
    ctx.waitUntil(logVisit(env, request, format, userAgent, acceptHeader));

    if (prefersMarkdown) {
      return new Response(getMarkdownContent(userAgent, acceptHeader), {
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-cache",
        },
      });
    } else {
      return new Response(getHtmlContent(userAgent, acceptHeader), {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-cache",
        },
      });
    }
  },
};

function classifyAgent(userAgent, acceptHeader, headers) {
  const ua = userAgent.toLowerCase();

  // AI LLM Training Crawlers
  if (ua.includes('gptbot')) return { type: 'AI Crawler', name: 'GPTBot (OpenAI)' };
  if (ua.includes('anthropic-ai')) return { type: 'AI Crawler', name: 'Anthropic Claude' };
  if (ua.includes('claude-web')) return { type: 'AI Crawler', name: 'Claude Web' };
  if (ua.includes('ccbot')) return { type: 'AI Crawler', name: 'CCBot (Common Crawl)' };
  if (ua.includes('perplexitybot')) return { type: 'AI Crawler', name: 'PerplexityBot' };
  if (ua.includes('google-extended')) return { type: 'AI Crawler', name: 'Google-Extended (Gemini)' };

  // AI RAG / Agent Platforms
  if (ua.includes('openai-retriever')) return { type: 'AI Agent', name: 'OpenAI Retriever' };
  if (ua.includes('youscraper-ai')) return { type: 'AI Agent', name: 'You.com RAG' };
  if (ua.includes('phind-crawler')) return { type: 'AI Agent', name: 'Phind Crawler' };

  // AI SEO Tools
  if (ua.includes('semrushbot-ai')) return { type: 'AI SEO', name: 'SEMrush AI' };
  if (ua.includes('rogerbot-ai')) return { type: 'AI SEO', name: 'Moz RogerBot AI' };

  // Headless Browser Automation (often AI tools)
  if (ua.includes('playwright')) return { type: 'Headless', name: 'Playwright' };
  if (ua.includes('puppeteer')) return { type: 'Headless', name: 'Puppeteer' };
  if (ua.includes('selenium')) return { type: 'Headless', name: 'Selenium' };
  if (ua.includes('chromedriver')) return { type: 'Headless', name: 'ChromeDriver' };

  // HTTP Libraries (commonly used by AI agents)
  if (ua.includes('axios')) return { type: 'HTTP Lib', name: 'axios' };
  if (ua.includes('python-requests')) return { type: 'HTTP Lib', name: 'Python requests' };
  if (ua.includes('go-http-client')) return { type: 'HTTP Lib', name: 'Go http client' };
  if (ua.includes('java') && ua.includes('httpclient')) return { type: 'HTTP Lib', name: 'Java HttpClient' };
  if (ua.includes('node-fetch')) return { type: 'HTTP Lib', name: 'Node.js fetch' };

  // CLI Tools
  if (ua.includes('curl')) return { type: 'CLI', name: 'curl' };
  if (ua.includes('wget')) return { type: 'CLI', name: 'wget' };
  if (ua.includes('httpie')) return { type: 'CLI', name: 'HTTPie' };

  // Search Engine Bots (non-AI)
  if (ua.includes('googlebot')) return { type: 'Search Bot', name: 'Googlebot' };
  if (ua.includes('bingbot')) return { type: 'Search Bot', name: 'Bingbot' };
  if (ua.includes('duckduckbot')) return { type: 'Search Bot', name: 'DuckDuckBot' };
  if (ua.includes('yandexbot')) return { type: 'Search Bot', name: 'YandexBot' };
  if (ua.includes('baiduspider')) return { type: 'Search Bot', name: 'BaiduSpider' };

  // Browsers (check for browser-specific headers)
  const hasBrowserHeaders = headers['sec-fetch-site'] || headers['sec-fetch-mode'] || headers['sec-ch-ua'];
  if (hasBrowserHeaders || ua.includes('mozilla/5.0')) {
    if (ua.includes('edg')) return { type: 'Browser', name: 'Edge' };
    if (ua.includes('chrome')) return { type: 'Browser', name: 'Chrome' };
    if (ua.includes('firefox')) return { type: 'Browser', name: 'Firefox' };
    if (ua.includes('safari')) return { type: 'Browser', name: 'Safari' };
    return { type: 'Browser', name: 'Browser' };
  }

  // Generic bot detection
  if (ua.includes('bot') || ua.includes('crawler') || ua.includes('spider')) {
    return { type: 'Bot', name: userAgent.split('/')[0] || 'Bot' };
  }

  return { type: 'Other', name: userAgent.split('/')[0] || 'Unknown' };
}

async function logVisit(env, request, format, userAgent, acceptHeader) {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(7);
  const key = `visit:${timestamp}:${random}`;

  const url = new URL(request.url);
  const headers = {};
  request.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });

  const cf = request.cf || {};
  const agentInfo = classifyAgent(userAgent, acceptHeader, headers);

  const visitData = {
    // Basic info
    format,
    userAgent,
    acceptHeader,
    timestamp: new Date(timestamp).toISOString(),

    // Request details
    path: url.pathname,
    method: request.method,
    referer: headers['referer'] || headers['referrer'] || null,

    // Additional headers
    acceptLanguage: headers['accept-language'] || null,
    acceptEncoding: headers['accept-encoding'] || null,
    dnt: headers['dnt'] || null,

    // Browser security headers (AI tools typically lack these)
    secFetchSite: headers['sec-fetch-site'] || null,
    secFetchMode: headers['sec-fetch-mode'] || null,
    secFetchDest: headers['sec-fetch-dest'] || null,

    // Cloudflare data
    ip: headers['cf-connecting-ip'] || null,
    country: cf.country || null,
    city: cf.city || null,
    asn: cf.asn || null,
    asOrganization: cf.asOrganization || null,
    botCategory: cf.verifiedBotCategory || null,
    httpProtocol: cf.httpProtocol || null,
    tlsVersion: cf.tlsVersion || null,

    // Agent classification
    agentType: agentInfo.type,
    agentName: agentInfo.name,
  };

  console.log("Logging visit:", agentInfo.type, agentInfo.name);

  await env.VISITS.put(key, JSON.stringify(visitData), {
    expirationTtl: 60 * 60 * 24 * 30, // Keep for 30 days
  });
}

async function handleStats(env) {
  try {
    const list = await env.VISITS.list({ limit: 100 });
    const visits = [];

    for (const key of list.keys) {
      const data = await env.VISITS.get(key.name);
      if (data) {
        visits.push(JSON.parse(data));
      }
    }

    // Sort by timestamp descending
    visits.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    // Generate stats summary
    const total = visits.length;
    const markdownCount = visits.filter(v => v.format === "markdown").length;
    const htmlCount = visits.filter(v => v.format === "html").length;

    // Count by agent type
    const agentTypes = {};
    visits.forEach(v => {
      const type = v.agentType || 'Unknown';
      agentTypes[type] = (agentTypes[type] || 0) + 1;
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
            max-width: 1200px;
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
        .user-agent {
            font-family: monospace;
            font-size: 0.85em;
            color: #666;
            word-break: break-all;
        }
        .agent-badge {
            display: inline-block;
            padding: 4px 10px;
            border-radius: 4px;
            font-size: 0.85em;
            font-weight: 600;
            margin-right: 8px;
        }
        .agent-ai-crawler { background: #e8f5e9; color: #1b5e20; border: 1px solid #4caf50; }
        .agent-ai-agent { background: #e1f5fe; color: #01579b; border: 1px solid #03a9f4; }
        .agent-ai-seo { background: #f3e5f5; color: #4a148c; border: 1px solid #9c27b0; }
        .agent-headless { background: #fff3e0; color: #e65100; border: 1px solid #ff9800; }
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
    </style>
</head>
<body>
    <div class="container">
        <h1>📊 Visit Statistics</h1>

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
                    <div class="mini-card-label">${type}</div>
                </div>
            `).join('')}
        </div>

        <h2>Recent Visits (Last 100) - Click to copy JSON</h2>
        <table>
            <thead>
                <tr>
                    <th style="width: 130px">Time</th>
                    <th style="width: 110px">Type</th>
                    <th style="width: 140px">Agent</th>
                    <th style="width: 50px">Fmt</th>
                    <th style="width: 100px">Location</th>
                    <th style="width: 100px">Network</th>
                    <th style="width: 80px">Protocol</th>
                    <th>User-Agent</th>
                    <th style="width: 200px">Headers</th>
                </tr>
            </thead>
            <tbody>
                ${visits.map((v, idx) => {
                  const agentClass = (v.agentType || 'Other').toLowerCase().replace(/\s+/g, '-');
                  const jsonData = JSON.stringify(v, null, 2);
                  const time = new Date(v.timestamp);
                  const timeStr = time.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
                  const dateStr = time.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

                  return `
                    <tr onclick="navigator.clipboard.writeText(${escapeHtml(JSON.stringify(jsonData))}); this.style.backgroundColor='#d4edda'; setTimeout(() => this.style.backgroundColor='', 500);" style="cursor: pointer;" title="Click to copy full JSON">
                        <td style="font-size: 0.8em;">
                            <div>${dateStr}</div>
                            <div style="color: #666;">${timeStr}</div>
                        </td>
                        <td><span class="agent-badge agent-${agentClass}" style="font-size: 0.75em; padding: 2px 6px;">${v.agentType || 'Other'}</span></td>
                        <td style="font-weight: 600; font-size: 0.85em;">${escapeHtml(v.agentName || 'Unknown')}</td>
                        <td><span class="format-badge format-${v.format}" style="padding: 2px 6px; font-size: 0.75em;">${v.format === 'markdown' ? 'MD' : 'HTM'}</span></td>
                        <td style="font-size: 0.75em;">
                            ${v.country ? `<div style="font-weight: 600;">${v.country}</div>` : ''}
                            ${v.city ? `<div style="color: #666;">${v.city}</div>` : ''}
                        </td>
                        <td style="font-size: 0.75em;">
                            ${v.asOrganization ? `<div style="color: #666;" title="AS${v.asn}">${escapeHtml(v.asOrganization.substring(0, 20))}${v.asOrganization.length > 20 ? '...' : ''}</div>` : ''}
                            ${v.asn ? `<div style="color: #999;">AS${v.asn}</div>` : ''}
                        </td>
                        <td style="font-size: 0.75em;">
                            ${v.httpProtocol ? `<div style="font-weight: 600;">${v.httpProtocol}</div>` : ''}
                            ${v.tlsVersion ? `<div style="color: #666;">${v.tlsVersion}</div>` : ''}
                        </td>
                        <td style="font-size: 0.75em; font-family: monospace; color: #666; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 250px;">
                            ${escapeHtml(v.userAgent || 'Unknown')}
                        </td>
                        <td style="font-size: 0.7em;">
                            ${v.acceptLanguage ? `<div style="color: #666;" title="Accept-Language">🌐 ${escapeHtml(v.acceptLanguage.split(',')[0])}</div>` : ''}
                            ${v.secFetchSite ? `<div style="color: #999;" title="Sec-Fetch-Site">🔒 ${v.secFetchSite}</div>` : ''}
                            ${v.dnt ? `<div style="color: #999;" title="Do Not Track">🚫 DNT:${v.dnt}</div>` : ''}
                            ${v.referer ? `<div style="color: #999;" title="Referer">↩️ ${escapeHtml(v.referer.substring(0, 20))}...</div>` : ''}
                        </td>
                    </tr>
                  `;
                }).join('')}
            </tbody>
        </table>
        <p style="color: #666; font-size: 0.85em; margin-top: 15px;">
            💡 Click any row to copy full request data as JSON<br>
            <span style="font-size: 0.9em;">Table shows: Time, Agent Type/Name, Format, Location (Country/City/IP), Network (ISP/ASN), Protocol (HTTP/TLS), User-Agent, and Key Headers</span>
        </p>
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
      headers: { "Content-Type": "text/plain" },
    });
  }
}

function getMarkdownContent(userAgent, acceptHeader) {
  return `FORMAT-DETECTED: MARKDOWN

This page confirms you fetched the MARKDOWN version of this test site.

Your AI tool or client requested Markdown format via the Accept header.

---

DETECTION DETAILS:
- Format Received: MARKDOWN (text/plain)
- User-Agent: ${userAgent}
- Accept Header: ${acceptHeader}
- Timestamp: ${new Date().toISOString()}

---

This is a test page designed to detect what format AI agents request when fetching web content.

You successfully received MARKDOWN format because your Accept header included text/markdown or text/plain before text/html.

CONFIRMATION: This response is MARKDOWN format, not HTML.
`;
}

function getHtmlContent(userAgent, acceptHeader) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="description" content="FORMAT-DETECTED: HTML - This page confirms you fetched the HTML version via ${escapeHtml(userAgent)}">
    <title>FORMAT-DETECTED: HTML</title>
    <style>
        body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            max-width: 800px;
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
            text-align: center;
        }
        .header h1 {
            margin: 0;
            font-size: 2.5em;
        }
        .alert {
            background: #fff3cd;
            border: 2px solid #ffc107;
            padding: 20px;
            margin: 20px 0;
            border-radius: 8px;
            font-weight: bold;
            font-size: 1.2em;
            text-align: center;
        }
        .detection-box {
            background: #f0f4ff;
            border-left: 4px solid #667eea;
            padding: 20px;
            margin: 20px 0;
            border-radius: 4px;
        }
        .detection-box strong {
            color: #667eea;
        }
        code {
            background: #f0f0f0;
            padding: 2px 6px;
            border-radius: 3px;
            font-family: "Courier New", monospace;
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>🌐 FORMAT-DETECTED: HTML</h1>
        </div>

        <div class="alert">
            This page confirms you fetched the HTML version of this test site.
        </div>

        <p>Your AI tool or browser requested HTML format via the Accept header.</p>

        <h2>Detection Details</h2>
        <div class="detection-box">
            <p><strong>Format Received:</strong> HTML (text/html)</p>
            <p><strong>User-Agent:</strong><br>${escapeHtml(userAgent)}</p>
            <p><strong>Accept Header:</strong><br><code>${escapeHtml(acceptHeader)}</code></p>
            <p><strong>Timestamp:</strong> ${new Date().toISOString()}</p>
        </div>

        <p>This is a test page designed to detect what format AI agents request when fetching web content.</p>

        <p><strong>You successfully received HTML format because your Accept header included text/html, or did not specify text/markdown or text/plain first.</strong></p>

        <div class="alert">
            CONFIRMATION: This response is HTML format, not Markdown.
        </div>
    </div>
</body>
</html>`;
}

function escapeHtml(text) {
  const map = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  };
  return text.replace(/[&<>"']/g, m => map[m]);
}
