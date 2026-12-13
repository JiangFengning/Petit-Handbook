/**
 * 离线手册聚合站反代（Cloudflare Worker）。
 *
 * 部署方式：Cloudflare Dashboard → Workers & Pages → 创建 Worker，粘贴本文件，部署后得到
 * `https://<worker>.<subdomain>.workers.dev`，再把该地址填入 GitHub 仓库
 * Settings → Secrets and variables → Actions → Variables 的 `HANDBOOK_AGGREGATOR_PROXY`。
 *
 * 路由约定：`/xbgd-api/<path>` → `https://xbgd.sanha2333.cn/api/<path>`。
 */

const UPSTREAM = 'https://xbgd.sanha2333.cn';
const FORWARD_HEADERS = ['accept', 'content-type', 'if-none-match', 'if-modified-since'];

/** 上游没有 CORS，且 `if-none-match` 会触发预检，这里统一补齐全套响应头。 */
const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS',
  'access-control-allow-headers': 'accept, content-type, if-none-match, if-modified-since',
  'access-control-expose-headers': 'etag, retry-after, cache-control',
  'access-control-max-age': '86400',
};

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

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
        { status: 502, headers: CORS_HEADERS },
      );
    }

    const responseHeaders = new Headers(upstream.headers);
    responseHeaders.delete('content-security-policy');
    responseHeaders.delete('content-security-policy-report-only');
    for (const [key, value] of Object.entries(CORS_HEADERS)) responseHeaders.set(key, value);

    return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
  },
};
