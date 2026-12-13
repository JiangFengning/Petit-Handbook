import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));

/**
 * 聚合站数据来自社区站点，响应头带 `connect-src 'self'` 且没有 CORS，
 * 浏览器无法直连；开发与生产都由本地反代 `/xbgd-api` 转发到上游 `/api`。
 */
const UPSTREAM = 'https://xbgd.sanha2333.cn';

/** `tauri android dev` 会注入局域网地址，供真机/模拟器访问开发服务器。 */
const devHost = process.env.TAURI_DEV_HOST;

export default defineConfig({
  // GitHub Pages 子路径部署时由 CI 注入，例如 `/MaaPetit/`
  base: process.env.VITE_BASE || '/',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(root, 'src'),
      '@resource-data': path.resolve(root, 'src/data/resource'),
    },
  },
  define: {
    __MXU_VERSION__: JSON.stringify('handbook'),
  },
  server: {
    port: 5188,
    strictPort: true,
    host: devHost || false,
    hmr: devHost ? { protocol: 'ws', host: devHost, port: 5189 } : undefined,
    proxy: {
      '/xbgd-api': {
        target: UPSTREAM,
        changeOrigin: true,
        followRedirects: false,
        rewrite: (requestPath) => requestPath.replace(/^\/xbgd-api/, '/api'),
      },
    },
  },
  // `vite preview` 不带代理，生产环境请使用 `node server.mjs`。
  preview: {
    proxy: {
      '/xbgd-api': {
        target: UPSTREAM,
        changeOrigin: true,
        followRedirects: false,
        rewrite: (requestPath) => requestPath.replace(/^\/xbgd-api/, '/api'),
      },
    },
  },
});
