/**
 * 将 client/src 中离线手册所需的共享源码同步到 handbook/src。
 *
 * 用法：pnpm --dir handbook run sync
 *
 * - 依赖闭包从 7 个入口（六个工作台 + 聚合站）递归解析 @/ 与相对导入。
 * - OVERRIDES 中的文件是手册站的本地改造版（去掉 Tauri / 后端依赖），不会被覆盖。
 * - components/shell/MobileNavTrigger.tsx 是手写的移动端导航触发器，也不参与同步。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_SRC = path.resolve(here, '../../client/src');
const REPO_ROOT = path.resolve(here, '../..');
const DEST = path.resolve(here, '../src');

const ENTRIES = [
  'components/CropWorkbenchModal.tsx',
  'components/FlowerWorkbenchModal.tsx',
  'components/CookingWorkbenchModal.tsx',
  'components/NeighborWorkbenchModal.tsx',
  'components/CreatureWorkbenchModal.tsx',
  'components/StarseaWorkbenchModal.tsx',
  'components/AggregatorPage.tsx',
];

/** 手册站的本地改造版：不覆盖，但仍会遍历它们的依赖。 */
const OVERRIDES = new Set([
  'utils/handbookIcons.ts',
  'components/aggregator/aggregatorIcons.ts',
  'services/aggregatorService.ts',
  // 诊断信息采集依赖应用 store 与 Tauri IPC，手册站只保留浏览器可见字段。
  'utils/diagnosticContext.ts',
]);

/** 完全跳过的文件：其依赖（ShellContext / appStore）与手册站无关。 */
const SKIP = new Set(['components/shell/MobileNavTrigger.tsx']);

/** 闭包之外仍需整体同步的目录/文件。 */
const EXTRA_DIRS = ['themes'];
const EXTRA_FILES = [
  'index.css',
  'maapetit.css',
  'vite-env.d.ts',
  // 只被 OVERRIDES 中的图标模块引用，依赖闭包不会遍历到。
  'data/aggregatorWikiIcons.json',
  // 只通过 `import('./exploration').X` 类型位置引用，正则扫描不到。
  'types/exploration.ts',
];

const EXTS = ['', '.ts', '.tsx', '.json', '/index.ts', '/index.tsx'];
const IMPORT_RE =
  /(?:import|export)[\s\S]*?from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]/g;

function resolveSpec(fromFile, spec) {
  let base;
  if (spec.startsWith('@/')) base = path.join(CLIENT_SRC, spec.slice(2));
  else if (spec.startsWith('.')) base = path.resolve(path.dirname(fromFile), spec);
  else return null;
  for (const ext of EXTS) {
    const candidate = base + ext;
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  }
  return null;
}

function collectClosure() {
  const seen = new Set();
  const stack = ENTRIES.map((entry) => path.join(CLIENT_SRC, entry));
  while (stack.length) {
    const file = stack.pop();
    const rel = path.relative(CLIENT_SRC, file).split(path.sep).join('/');
    if (seen.has(file) || SKIP.has(rel)) continue;
    seen.add(file);
    const text = fs.readFileSync(file, 'utf8');
    for (const match of text.matchAll(IMPORT_RE)) {
      const spec = match[1] || match[2];
      if (!spec) continue;
      const resolved = resolveSpec(file, spec);
      if (resolved && !seen.has(resolved)) stack.push(resolved);
    }
  }
  return [...seen];
}

function copyFile(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}

function copyDir(from, to) {
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const source = path.join(from, entry.name);
    const target = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(source, target);
    else copyFile(source, target);
  }
}

const files = collectClosure();
let copied = 0;
for (const file of files) {
  const rel = path.relative(CLIENT_SRC, file).split(path.sep).join('/');
  if (OVERRIDES.has(rel)) continue;
  copyFile(file, path.join(DEST, rel));
  copied++;
}
for (const dir of EXTRA_DIRS) copyDir(path.join(CLIENT_SRC, dir), path.join(DEST, dir));
for (const file of EXTRA_FILES) copyFile(path.join(CLIENT_SRC, file), path.join(DEST, file));

// @resource-data 别名指向 handbook/src/data/resource
for (const name of ['cooking_ingredients.json', 'material_prices.json']) {
  copyFile(path.join(REPO_ROOT, 'resource/data', name), path.join(DEST, 'data/resource', name));
}

console.log(`同步完成：${copied} 个源文件（跳过 ${OVERRIDES.size} 个本地改造文件）`);
