import { openApiDocument } from "../src/lib/openapi";
import { frontendEffects, fieldEffects } from "../src/lib/public-contract";

function escapeHtml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char]!,
  );
}

function embedJson(value: unknown) {
  // JSON is embedded as data, not evaluated JavaScript. Escape raw-text end tags.
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export function renderApiDocument(assets: {
  css: string;
  bundle: string;
  licenses: string;
  displaySpec: unknown;
}) {
  const spec = embedJson(openApiDocument);
  const bundle = assets.bundle
    .replace(/\/\/# sourceMappingURL=.*$/gm, "")
    .replace(/<\/script/gi, "<\\/script");
  const css = assets.css
    .replace(/\/\*# sourceMappingURL=.*?\*\//g, "")
    .replace(/<\/style/gi, "<\\/style");
  const effects = frontendEffects
    .map(
      (effect) =>
        `<tr><td>${escapeHtml(effect.label)}</td><td><span class="badge ${effect.changesPublicApi ? "changes" : "keeps"}">${effect.changesPublicApi ? "更新公開資料" : "維持現有版本"}</span></td><td>${escapeHtml(effect.effect)}</td></tr>`,
    )
    .join("\n");
  const fields = fieldEffects
    .map(
      (field) =>
        `<tr><td><code>${escapeHtml(field.field)}</code></td><td><code>${escapeHtml(field.output)}</code></td><td>${escapeHtml(field.frontend)}</td></tr>`,
    )
    .join("\n");
  return `<!doctype html>
<html lang="zh-Hant">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'">
  <title>DCT 18TH CMS · API 文件</title>
  <style data-vendor="swagger-ui">${css}</style>
  <style>
    :root { color-scheme: light; --ink: #252d29; --muted: #667164; --line: #dfe4d7; --paper: #f7f8f3; --accent: #d7e76b; }
    * { box-sizing: border-box; }
    body { margin: 0; color: var(--ink); background: var(--paper); font: 15px/1.7 system-ui, -apple-system, "Segoe UI", sans-serif; }
    main { width: min(1320px, 100%); margin: auto; padding: 40px 24px 64px; }
    h1 { font-size: clamp(28px, 4vw, 40px); line-height: 1.25; margin: 14px 0; }
    h2 { font-size: 22px; margin: 0 0 16px; }
    p { margin: 10px 0; }
    .eyebrow { font-size: 12px; letter-spacing: .18em; color: var(--muted); font-weight: 700; }
    .intro { max-width: 840px; color: var(--muted); }
    .toolbar, nav { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin: 24px 0; }
    nav a { color: var(--ink); padding: 6px 0; margin-right: 14px; text-underline-offset: 5px; }
    button { border: 1px solid #bdcd5f; border-radius: 6px; padding: 11px 18px; background: var(--accent); color: var(--ink); font: inherit; font-weight: 600; cursor: pointer; }
    input { font: inherit; color: var(--ink); border: 1px solid #a9b39d; padding: 10px 12px; border-radius: 6px; width: min(440px, 100%); background: white; }
    button:focus-visible, input:focus-visible, a:focus-visible { outline: 3px solid #667a40; outline-offset: 3px; }
    .panel { background: white; border: 1px solid var(--line); border-radius: 12px; padding: 26px; margin: 24px 0; scroll-margin-top: 20px; }
    .help { color: var(--muted); font-size: 13px; }
    .error { color: #a72828; }
    .table-scroll { overflow-x: auto; }
    .table-scroll table { border-collapse: collapse; text-align: left; width: 100%; min-width: 600px; }
    .table-scroll th, .table-scroll td { padding: 14px 12px; vertical-align: top; border-bottom: 1px solid var(--line); }
    .table-scroll th { background: var(--paper); font-size: 13px; }
    .badge { display: inline-block; white-space: nowrap; padding: 3px 9px; border-radius: 5px; font-size: 12px; }
    .changes { background: #e8f2c3; color: #3c5524; }
    .keeps { background: #f0f2ed; color: #60665d; }
    code, pre { font-family: ui-monospace, Consolas, monospace; font-size: 13px; }
    pre { overflow: auto; padding: 18px; border-radius: 8px; background: #f1f3ed; line-height: 1.65; }
    .swagger-ui { font-family: inherit; }
    .swagger-ui .wrapper { padding: 0; }
    .swagger-ui .auth-wrapper { display: none; }
    .swagger-ui .info { margin: 20px 0; }
    .swagger-ui .information-container { border-bottom: 1px solid var(--line); }
    .swagger-ui .opblock-summary-path { overflow-wrap: anywhere; }
    details { margin-top: 24px; }
    summary { cursor: pointer; color: var(--muted); }
    details pre { max-height: 360px; white-space: pre-wrap; }
    footer { color: var(--muted); font-size: 12px; margin-top: 30px; }
    @media (max-width: 640px) { main { padding: 24px 12px; } .panel { padding: 18px 14px; } .toolbar { align-items: stretch; flex-direction: column; } input { width: 100%; } .swagger-ui .opblock .opblock-summary { flex-wrap: wrap; } }
  </style>
</head>
<body>
<main>
  <header>
    <div class="eyebrow">DCT 18TH / CONTENT API · OPENAPI 3.1</div>
    <h1>CMS API 與前端串接文件</h1>
    <p class="intro">前端維持自己的網站設計，透過公開 API 取得正式作品。這份獨立文件內含完整規格、欄位與操作對照，可直接用瀏覽器離線開啟。</p>
    <nav aria-label="文件導覽"><a href="#integration">開始串接</a><a href="#effects">後臺操作影響</a><a href="#fields">欄位對照</a><a href="#reference">完整 API 規格</a></nav>
    <button id="download-spec" type="button">下載 OpenAPI JSON</button>
  </header>
  <section class="panel" id="integration" aria-labelledby="integration-heading">
    <h2 id="integration-heading">開始串接</h2>
    <p>公開端點：<code>GET /api/v1/works</code>、<code>GET /api/v1/works/{slug}</code>、<code>GET /api/v1/navigation</code>。不需要 Cookie 或金鑰。</p>
    <form id="server-form">
      <label for="cms-base">CMS 網址</label>
      <div class="toolbar"><input id="cms-base" type="url" value="http://localhost:3000" required autocomplete="off" spellcheck="false"><button type="submit">更新範例網址</button></div>
    </form>
    <p id="server-status" class="help" role="status">網址設定只影響範例與下載的規格，不會連線或修改網站。</p>
    <pre><code id="fetch-example"></code></pre>
    <p class="help">請處理 404（未發布或已下架）與 503（服務暫時無法使用）。若從瀏覽器跨網域讀取，將官網的完整 Origin 加入 CMS 的 FRONTEND_ORIGINS。已開啟的前端頁面仍需重新抓取資料。</p>
    <p class="help">本檔提供唯讀文件，關閉 Try it out。登入及管理操作需在 CMS 的同源工作階段執行；不需要在此輸入密碼、Cookie 或伺服器金鑰。需要 API 工具測試時，可下載 OpenAPI JSON 匯入工具並設定目標 CMS 網址。</p>
  </section>
  <section class="panel" id="effects" aria-labelledby="effects-heading">
    <h2 id="effects-heading">後臺操作如何影響前端</h2>
    <div class="table-scroll"><table><thead><tr><th scope="col">後臺操作</th><th scope="col">公開 API</th><th scope="col">前端變化</th></tr></thead><tbody>${effects}</tbody></table></div>
  </section>
  <section class="panel" id="fields" aria-labelledby="fields-heading">
    <h2 id="fields-heading">欄位對照（發布後生效）</h2>
    <div class="table-scroll"><table><thead><tr><th scope="col">後臺欄位</th><th scope="col">API 回傳</th><th scope="col">前端用途</th></tr></thead><tbody>${fields}</tbody></table></div>
  </section>
  <section class="panel" id="reference" aria-labelledby="reference-heading">
    <h2 id="reference-heading">完整 API 規格</h2>
    <div id="swagger-ui"></div>
    <noscript>請啟用瀏覽器 JavaScript 以展開完整 Swagger 規格；操作與欄位對照仍可直接閱讀。</noscript>
  </section>
  <details><summary>Swagger UI 與第三方授權資訊</summary><pre>${escapeHtml(assets.licenses)}</pre></details>
  <footer>規格版本 ${escapeHtml(openApiDocument.info.version)} · 由專案內的 schema 與欄位對照產生。更新 API 後執行 npm run api:export，重新提供本檔。</footer>
</main>
<script id="openapi-document" type="application/json">${spec}</script>
<script id="openapi-display" type="application/json">${embedJson(assets.displaySpec)}</script>
<script data-vendor="swagger-ui">${bundle}</script>
<script>
  const originalSpec = JSON.parse(document.getElementById('openapi-document').textContent);
  const displaySpec = JSON.parse(document.getElementById('openapi-display').textContent);
  let activeSpec = originalSpec;
  const ui = SwaggerUIBundle({
    spec: displaySpec, dom_id: '#swagger-ui', deepLinking: true,
    docExpansion: 'list', defaultModelsExpandDepth: 0, filter: true,
    supportedSubmitMethods: [], tryItOutEnabled: false,
    validatorUrl: null, persistAuthorization: false,
    queryConfigEnabled: false, syntaxHighlight: false
  });
  function showExample(origin) {
    document.getElementById('fetch-example').textContent =
      'const response = await fetch(' + JSON.stringify(origin + '/api/v1/works?view=full') + ', {\\n' +
      '  cache: "no-store",\\n  credentials: "omit",\\n});\\n' +
      'if (!response.ok) throw new Error("CMS API: " + response.status);\\n' +
      'const { data: works } = await response.json();';
  }
  showExample(originalSpec.servers[0].url);
  document.getElementById('server-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const status = document.getElementById('server-status');
    try {
      const url = new URL(document.getElementById('cms-base').value.trim());
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw new Error('invalid');
      activeSpec = { ...originalSpec, servers: [{ url: url.origin, description: '指定的 CMS 主機' }] };
      ui.specActions.updateJsonSpec({ ...displaySpec, servers: activeSpec.servers });
      showExample(url.origin);
      status.className = 'help';
      status.textContent = '已更新範例與下載內容中的 CMS 網址，未送出任何 API 請求。';
    } catch {
      status.className = 'error';
      status.textContent = '請填寫完整 HTTP / HTTPS 網址，不含帳密、子路徑、查詢參數或錨點。';
    }
  });
  document.getElementById('download-spec').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(activeSpec, null, 2) + '\\n'], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'openapi.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
</script>
</body>
</html>
`;
}
