/**
 * Cloudflare Worker：托管 handbook/dist 静态站点，并同源反代聚合站。
 *
 * `/xbgd-api/<path>` → `https://xbgd.sanha2333.cn/api/<path>`，其余请求交给静态资产。
 * 本地开发与 Node 生产仍分别走 Vite proxy 和 server.mjs，互不影响。
 */

const UPSTREAM = 'https://xbgd.sanha2333.cn';
const FORWARD_HEADERS = ['accept', 'content-type', 'if-none-match', 'if-modified-since'];

async function proxyAggregator(request) {
  const url = new URL(request.url);
  const target = `${UPSTREAM}/api${url.pathname.replace(/^\/xbgd-api/, '')}${url.search}`;

  const headers = new Headers();
  for (const key of FORWARD_HEADERS) {
    const value = request.headers.get(key);
    if (value) headers.set(key, value);
  }

  const hasBody = !['GET', 'HEAD'].includes(request.method);
  try {
    const upstream = await fetch(target, {
      method: request.method,
      headers,
      body: hasBody ? request.body : undefined,
      redirect: 'manual',
    });
    const responseHeaders = new Headers(upstream.headers);
    responseHeaders.delete('content-security-policy');
    responseHeaders.delete('content-security-policy-report-only');
    return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
  } catch (error) {
    return Response.json(
      { success: false, message: `Upstream unavailable: ${error}` },
      { status: 502 },
    );
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/xbgd-api' || url.pathname.startsWith('/xbgd-api/')) {
      return proxyAggregator(request);
    }
    return env.ASSETS.fetch(request);
  },
};
