/**
 * 离线手册聚合站反代（Cloudflare Worker）。
 *
 * 部署方式：Cloudflare Dashboard → Workers & Pages → 创建 Worker，粘贴本文件，部署后得到
 * `https://<worker>.<subdomain>.workers.dev`，再把该地址填入 GitHub 仓库
 * Settings → Secrets and variables → Actions → Variables 的 `HANDBOOK_AGGREGATOR_PROXY`。
 *
 * 路由约定：`/xbgd-api/<path>` 或 `/<path>` → `https://xbgd.sanha2333.cn/api/<path>`。
 *
 * 来源白名单：默认仅放行 GitHub Pages 站点与本地开发端口。若需自定义或扩展来源，
 * 在 Worker 的 Settings → Variables 中新增环境变量 `ALLOWED_ORIGINS`，
 * 以英文逗号分隔，例如 `https://a.github.io,https://b.example.com`。
 */

const UPSTREAM = 'https://xbgd.sanha2333.cn';
const FORWARD_HEADERS = ['accept', 'content-type', 'if-none-match', 'if-modified-since'];

/** 默认允许的来源：GitHub Pages 站点与本地开发端口。 */
const DEFAULT_ALLOWED_ORIGINS = [
  'https://jiangfengning.github.io',
  'http://localhost:5188',
  'http://localhost:4321',
  'http://127.0.0.1:5188',
  'http://127.0.0.1:4321',
];

/** 解析白名单：环境变量会与默认列表合并（去重），便于部署者扩展而不覆盖内置来源。 */
function resolveAllowedOrigins(envValue) {
  const custom = String(envValue || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return [...new Set([...DEFAULT_ALLOWED_ORIGINS, ...custom])];
}

/** 优先取 Origin；缺失时退回到 Referer 的 origin，兼容少数不带 Origin 的请求。 */
function extractRequestOrigin(request) {
  const origin = request.headers.get('origin');
  if (origin) return origin.replace(/\/+$/, '');
  const referer = request.headers.get('referer');
  if (referer) {
    try {
      return new URL(referer).origin;
    } catch {
      return null;
    }
  }
  return null;
}

function isOriginAllowed(origin, allowed) {
  if (!origin) return false;
  return allowed.some((item) => item === origin);
}

/** 回显具体 Origin（而非 `*`），确保预检与实际请求都能通过浏览器校验。 */
function buildCorsHeaders(origin) {
  return {
    'access-control-allow-origin': origin || 'null',
    'access-control-allow-methods': 'GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS',
    'access-control-allow-headers': 'accept, content-type, if-none-match, if-modified-since',
    'access-control-expose-headers': 'etag, retry-after, cache-control',
    'access-control-max-age': '86400',
    vary: 'Origin',
  };
}

export default {
  async fetch(request, env) {
    const allowedOrigins = resolveAllowedOrigins(env?.ALLOWED_ORIGINS);
    const origin = extractRequestOrigin(request);

    // 预检请求：来源不在白名单则直接拒绝（不回显 ACAO，浏览器不会放行后续请求）。
    if (request.method === 'OPTIONS') {
      if (!isOriginAllowed(origin, allowedOrigins)) {
        return new Response(null, { status: 403 });
      }
      return new Response(null, { status: 204, headers: buildCorsHeaders(origin) });
    }

    // 非预检请求：同样校验来源，非法来源返回 403。
    if (!isOriginAllowed(origin, allowedOrigins)) {
      return Response.json(
        { success: false, message: 'Origin not allowed' },
        { status: 403, headers: buildCorsHeaders(origin) },
      );
    }

    const corsHeaders = buildCorsHeaders(origin);
    const url = new URL(request.url);
    const target = `${UPSTREAM}/api${url.pathname.replace(/^\/xbgd-api/, '')}${url.search}`;

    const headers = new Headers();
    for (const key of FORWARD_HEADERS) {
      const value = request.headers.get(key);
      if (value) headers.set(key, value);
    }

    const hasBody = !['GET', 'HEAD'].includes(request.method);
    let upstream;
    try {
      upstream = await fetch(target, {
        method: request.method,
        headers,
        body: hasBody ? request.body : undefined,
        redirect: 'manual',
      });
    } catch (error) {
      return Response.json(
        { success: false, message: `Upstream unavailable: ${error}` },
        { status: 502, headers: corsHeaders },
      );
    }

    const responseHeaders = new Headers(upstream.headers);
    responseHeaders.delete('content-security-policy');
    responseHeaders.delete('content-security-policy-report-only');
    for (const [key, value] of Object.entries(corsHeaders)) responseHeaders.set(key, value);

    return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
  },
};
