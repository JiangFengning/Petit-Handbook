import { useTranslation } from 'react-i18next';
import { Menu } from 'lucide-react';
import clsx from 'clsx';
import { useIsMobile } from '@/hooks/useIsMobile';

/** 手册站没有 ShellContext，移动端汉堡按钮通过自定义事件交给 App 打开侧边导航。 */
export const MOBILE_NAV_TOGGLE_EVENT = 'maapetit-handbook:toggle-nav';

export interface MobileNavTriggerProps {
  className?: string;
}

/**
 * 移动端页面头部左侧的导航按钮，`>=768px` 时返回 `null`，桌面布局不受影响。
 */
export function MobileNavTrigger({ className }: MobileNavTriggerProps) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();

  if (!isMobile) return null;

  return (
    <button
      type="button"
      data-testid="mobile-nav-trigger"
      onClick={() => window.dispatchEvent(new CustomEvent(MOBILE_NAV_TOGGLE_EVENT))}
      aria-label={t('redesign.nav.sidebarLabel', '打开导航菜单')}
      title={t('redesign.nav.sidebarLabel', '打开导航菜单')}
      className={clsx(
        'relative w-9 h-9 rounded-[8px] border border-border-strong bg-bg-elevated text-text-secondary',
        'inline-flex items-center justify-center shrink-0 shadow-[var(--mp-shadow-ctrl)]',
        'hover:bg-bg-hover hover:text-text-primary active:scale-[0.98] transition-colors',
        className,
      )}
    >
      <Menu className="w-[18px] h-[18px]" strokeWidth={1.9} />
    </button>
  );
}
