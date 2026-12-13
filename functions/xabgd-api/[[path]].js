/**
 * Cloudflare Pages Functions：聚合站同源反代。
 *
 * 路由：`/xbgd-api/<path>` → `https://xbgd.sanha2333.cn/api/<path>`。
 * 与静态站点同源，因此没有 CORS/预检问题，也不需要额外 Worker 或仓库变量。
 * 仅在 Cloudflare Pages 部署时生效；本地开发仍走 Vite proxy，Node 生产仍走 server.mjs。
 */

const UPSTREAM = 'https://xbgd.sanha2333.cn';
const FORWARD_HEADERS = ['accept', 'content-type', 'if-none-match', 'if-modified-since'];

export async function onRequest(context) {
  const { request, params } = context;
  const segments = Array.isArray(params.path) ? params.path : [params.path].filter(Boolean);
  const url = new URL(request.url);
  const target = `${UPSTREAM}/api/${segments.join('/')}${url.search}`;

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
      { status: 502 },
    );
  }

  const responseHeaders = new Headers(upstream.headers);
  responseHeaders.delete('content-security-policy');
  responseHeaders.delete('content-security-policy-report-only');
  return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
}
