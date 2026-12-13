/**
 * 排障环境快照：以纯白名单方式采集并格式化系统环境与客户端配置。
 *
 * 严禁序列化原始配置对象。所有字段都必须在这里显式挑选，因此 CDK、GitHub PAT、
 * 密码、代理地址、Webhook / QQ Bot 凭据、含用户名的本地路径、ADB 地址、
 * 窗口标题与自定义实例名不会进入日志或导出清单。
 */

import type { ExternalNotificationSettings } from '@/types/config';
import type { ProjectInterface } from '@/types/interface';
import type { FileLoggerStatus } from './fileLogWriter';

export interface ClientConfigSnapshotInput {
  projectName?: string;
  projectVersion?: string;
  clientVersion?: string;
  mode?: string;
  maafwVersion?: string | null;
  os?: string;
  osVersion?: string;
  arch?: string;
  tauriVersion?: string;
  elevated?: boolean;
  webview2Mode?: 'system' | 'bundled' | 'n/a' | 'unknown';
  locale?: string;
  uiLanguage?: string;
  timezone?: string;
  autostartEnabled?: boolean;
  launchedByAutostart?: boolean;
  quitAfterRun?: boolean;
  autoRunOnLaunch?: boolean;
  autoStartConfigured?: boolean;
  projectInterface?: ProjectInterface | null;
  activeInstance?: { controllerName?: string; resourceName?: string } | null;
  instances?: Array<{ controllerName?: string }>;
  updateChannel?: string;
  autoUpdate?: boolean;
  proxyUrl?: string;
  tcpCompatMode?: boolean;
  hdrCaptureMode?: string;
  hdrBrightness?: number;
  minimizeToTray?: boolean;
  releaseWindowWhenIdle?: boolean;
  webServerEnabled?: boolean;
  allowLanAccess?: boolean;
  logRetentionDays?: number;
  devMode?: boolean;
  externalNotification?: ExternalNotificationSettings | null;
  logFileStatus?: FileLoggerStatus | null;
  currentLogFile?: string | null;
}

export interface ClientConfigSnapshotEntry {
  key: string;
  value: string;
}

export interface ClientConfigDiagnosticSnapshot {
  entries: ClientConfigSnapshotEntry[];
}

/** 与 Rust `ExportClientContext` 对齐的可选载荷。 */
export interface ExportClientContextPayload {
  clientVersion?: string;
  maafwVersion?: string;
  currentLogFile?: string;
  locale?: string;
  timezone?: string;
  fileLoggerStatus?: string;
  summaryLines: string[];
}

function singleLine(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim().slice(0, 200);
}

function controllerType(
  projectInterface: ProjectInterface | null | undefined,
  name: string | undefined,
): string | undefined {
  if (!name || !projectInterface) return undefined;
  return projectInterface.controller.find((controller) => controller.name === name)?.type;
}

function resourceName(
  projectInterface: ProjectInterface | null | undefined,
  name: string | undefined,
): string | undefined {
  if (!name || !projectInterface) return undefined;
  return projectInterface.resource.find((resource) => resource.name === name)?.name;
}

function proxyScheme(url: string | undefined): 'none' | 'http' | 'https' | 'socks5' | 'other' {
  const trimmed = url?.trim();
  if (!trimmed) return 'none';
  try {
    const scheme = new URL(trimmed).protocol.replace(':', '').toLowerCase();
    return scheme === 'http' || scheme === 'https' || scheme === 'socks5' ? scheme : 'other';
  } catch {
    return 'other';
  }
}

function notificationSummary(
  settings: ExternalNotificationSettings | null | undefined,
): string {
  if (!settings || settings.delivery?.enable !== true) return 'disabled';
  const counts: Record<string, number> = {};
  for (const config of settings.configs ?? []) {
    const type = String(config.type).replace(/[^A-Za-z0-9]/g, '') || 'unknown';
    counts[type] = (counts[type] ?? 0) + 1;
  }
  const parts = Object.keys(counts)
    .sort()
    .map((type) => `${type}×${counts[type]}`);
  return parts.length > 0 ? `enabled=true (${parts.join(', ')})` : 'enabled=true';
}

function fileLoggerSummary(status: FileLoggerStatus | null | undefined): string | undefined {
  if (!status) return undefined;
  const parts = [
    `state=${status.state}`,
    `writtenLines=${status.writtenLines}`,
    `writtenBatches=${status.writtenBatches}`,
    `droppedCount=${status.droppedCount}`,
  ];
  if (status.retryCount > 0) parts.push(`retryCount=${status.retryCount}`);
  if (status.lastDiagnostic) {
    // 只保留阶段与分类，不带原始错误信息（可能包含路径）。
    const attempt = status.lastDiagnostic.attempt
      ? `#${status.lastDiagnostic.attempt}`
      : '';
    parts.push(`lastDiagnostic=${status.lastDiagnostic.phase}:${status.lastDiagnostic.kind}${attempt}`);
  }
  return parts.join(' ');
}

/**
 * 纯函数：把已采集的白名单字段整理成固定顺序的快照。
 */
export function buildClientConfigSnapshot(
  input: ClientConfigSnapshotInput = {},
): ClientConfigDiagnosticSnapshot {
  const entries: ClientConfigSnapshotEntry[] = [];
  const push = (key: string, value: unknown) => {
    if (value === undefined || value === null) return;
    const text = typeof value === 'string' ? singleLine(value) : String(value);
    if (!text) return;
    entries.push({ key, value: text });
  };

  const projectInterface = input.projectInterface ?? null;

  push('projectName', input.projectName ?? projectInterface?.name);
  push('projectVersion', input.projectVersion ?? projectInterface?.version);
  push('clientVersion', input.clientVersion);
  push('mode', input.mode);
  push('maafwVersion', input.maafwVersion);

  push('os', input.os);
  push('osVersion', input.osVersion);
  push('arch', input.arch);
  push('tauriVersion', input.tauriVersion);
  push('elevated', input.elevated);
  push('webview2Mode', input.webview2Mode);
  push('locale', input.locale);
  push('uiLanguage', input.uiLanguage);
  push('timezone', input.timezone);

  push('autostartEnabled', input.autostartEnabled);
  push('launchedByAutostart', input.launchedByAutostart);
  push('quitAfterRun', input.quitAfterRun);
  push('autoRunOnLaunch', input.autoRunOnLaunch);
  push('autoStartConfigured', input.autoStartConfigured);

  const activeType = controllerType(projectInterface, input.activeInstance?.controllerName);
  push('activeControllerType', activeType);
  push(
    'activeResourceName',
    resourceName(projectInterface, input.activeInstance?.resourceName),
  );

  const instances = input.instances ?? [];
  if (instances.length > 0) {
    push('instanceCount', instances.length);
    const counts: Record<string, number> = {};
    for (const instance of instances) {
      const type = controllerType(projectInterface, instance.controllerName) ?? 'unknown';
      counts[type] = (counts[type] ?? 0) + 1;
    }
    push(
      'controllerCounts',
      Object.keys(counts)
        .sort()
        .map((type) => `${type}×${counts[type]}`)
        .join(', '),
    );
  }

  push('updateChannel', input.updateChannel);
  push('autoUpdate', input.autoUpdate);
  push('proxyScheme', input.proxyUrl === undefined ? undefined : proxyScheme(input.proxyUrl));
  push('tcpCompatMode', input.tcpCompatMode);
  push('hdrCaptureMode', input.hdrCaptureMode);
  push('hdrBrightness', input.hdrBrightness);
  push('minimizeToTray', input.minimizeToTray);
  push('releaseWindowWhenIdle', input.releaseWindowWhenIdle);
  push('webServerEnabled', input.webServerEnabled);
  push('allowLanAccess', input.allowLanAccess);
  push('logRetentionDays', input.logRetentionDays);
  push('devMode', input.devMode);
  if (input.externalNotification !== undefined) {
    push('externalNotification', notificationSummary(input.externalNotification));
  }

  push('currentLogFile', input.currentLogFile ?? input.logFileStatus?.logFileName);
  push('fileLoggerStatus', fileLoggerSummary(input.logFileStatus));

  return { entries };
}

/**
 * 供 `export-manifest.txt` 与会话日志复用：固定顺序的 `key: value` 行。
 */
export function formatDiagnosticSnapshotLines(
  snapshot: ClientConfigDiagnosticSnapshot,
): string[] {
  return snapshot.entries.map(({ key, value }) => `${key}: ${value}`);
}

/**
 * 这些字段已经由 `export-manifest.txt` 的 [Environment] / [Client context] 单独展示，
 * Snapshot 中不再重复。
 */
const EXPORT_TOP_LEVEL_KEYS = new Set([
  'os',
  'osVersion',
  'arch',
  'tauriVersion',
  'clientVersion',
  'elevated',
  'webview2Mode',
  'autostartEnabled',
  'launchedByAutostart',
  'quitAfterRun',
  'locale',
  'timezone',
  'currentLogFile',
  'fileLoggerStatus',
  'maafwVersion',
]);

export function toExportClientContext(
  snapshot: ClientConfigDiagnosticSnapshot,
): ExportClientContextPayload {
  const values = new Map(snapshot.entries.map(({ key, value }) => [key, value] as const));
  return {
    clientVersion: values.get('clientVersion'),
    maafwVersion: values.get('maafwVersion'),
    currentLogFile: values.get('currentLogFile'),
    locale: values.get('locale'),
    timezone: values.get('timezone'),
    fileLoggerStatus: values.get('fileLoggerStatus'),
    summaryLines: formatDiagnosticSnapshotLines({
      entries: snapshot.entries.filter(({ key }) => !EXPORT_TOP_LEVEL_KEYS.has(key)),
    }),
  };
}

/**
 * 手册站改造：没有应用 store 与 Tauri IPC，运行时诊断只输出浏览器可见的环境字段。
 */
export async function collectRuntimeDiagnosticContext(): Promise<ClientConfigDiagnosticSnapshot> {
  let logFileStatus: FileLoggerStatus | null = null;
  try {
    const { getFileLoggerStatus } = await import('./logger');
    logFileStatus = getFileLoggerStatus();
  } catch {
    /* 手册站没有文件日志时忽略 */
  }

  let timezone: string | undefined;
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    /* ignore */
  }

  const locale =
    typeof navigator !== 'undefined' && navigator.language ? navigator.language : undefined;

  return buildClientConfigSnapshot({
    clientVersion: typeof __MXU_VERSION__ === 'undefined' ? undefined : __MXU_VERSION__,
    mode: import.meta.env.DEV ? 'dev' : 'prod',
    locale,
    timezone,
    logFileStatus,
    currentLogFile: logFileStatus?.logFileName,
  });
}
