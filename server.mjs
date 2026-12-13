/**
 * 离线手册的生产静态服务器。
 *
 * - `dist/` 提供构建产物。
 * - `/xbgd-api/*` 反代到聚合站上游 `https://xbgd.sanha2333.cn/api/*`：
 *   上游响应带 `connect-src 'self'` 且未开放 CORS，必须由同源服务端代理。
 * - 除聚合站外，所有数据都在本地打包，可离线使用。
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(ROOT, 'dist');
const PORT = Number(process.env.PORT ?? 4321);
const HOST = process.env.HOST ?? '0.0.0.0';
const UPSTREAM = process.env.HANDBOOK_UPSTREAM ?? 'https://xbgd.sanha2333.cn';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

const UPSTREAM_HEADERS = ['content-type', 'etag', 'retry-after', 'cache-control'];

async function proxy(request, response) {
  const target = `${UPSTREAM}${request.url.replace(/^\/xbgd-api/, '/api')}`;
  const headers = { accept: request.headers.accept ?? 'application/json' };
  for (const name of ['content-type', 'if-none-match', 'if-modified-since']) {
    if (request.headers[name]) headers[name] = request.headers[name];
  }
  try {
    const upstream = await fetch(target, {
      method: request.method,
      headers,
      body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request,
      duplex: 'half',
      redirect: 'manual',
      signal: AbortSignal.timeout(20_000),
    });
    const outgoing = {};
    for (const name of UPSTREAM_HEADERS) {
      const value = upstream.headers.get(name);
      if (value) outgoing[name] = value;
    }
    response.writeHead(upstream.status, outgoing);
    if (!upstream.body) {
      response.end();
      return;
    }
    Readable.fromWeb(upstream.body).pipe(response);
  } catch (error) {
    response.writeHead(502, { 'content-type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({ success: false, error: String(error) }));
  }
}

function serveStatic(request, response) {
  const url = new URL(request.url ?? '/', 'http://localhost');
  const relative = decodeURIComponent(url.pathname);
  const file = path.resolve(DIST, `.${relative === '/' ? '/index.html' : relative}`);
  if (!file.startsWith(DIST)) {
    response.writeHead(403).end('Forbidden');
    return;
  }
  fs.stat(file, (error, stats) => {
    if (error || !stats.isFile()) {
      // SPA 兜底
      const index = path.join(DIST, 'index.html');
      fs.readFile(index, (readError, content) => {
        if (readError) {
          response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
          response.end('运行 `pnpm build` 生成 dist 后再启动。');
          return;
        }
        response.writeHead(200, { 'content-type': MIME['.html'] });
        response.end(content);
      });
      return;
    }
    const type = MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
    const immutable = relative.startsWith('/assets/') && /\.[0-9a-f]{8,}\./.test(relative);
    response.writeHead(200, {
      'content-type': type,
      'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
    fs.createReadStream(file).pipe(response);
  });
}

const server = http.createServer((request, response) => {
  if ((request.url ?? '').startsWith('/xbgd-api/')) {
    void proxy(request, response);
    return;
  }
  serveStatic(request, response);
});

server.listen(PORT, HOST, () => {
  console.log(`离线手册已启动：http://localhost:${PORT}`);
  console.log(`聚合站代理：/xbgd-api -> ${UPSTREAM}/api`);
});
