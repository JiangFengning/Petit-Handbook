import { lazy, Suspense, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Toaster } from 'sonner';
import clsx from 'clsx';
import {
  ChefHat,
  Flower2,
  Globe2,
  Menu,
  Moon,
  Shell,
  Sparkles,
  Sprout,
  Sun,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { applyTheme, resolveThemeMode, type ThemeMode } from '@/themes';
import {
  setLanguage,
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from '@/i18n';
import { useIsMobile } from '@/hooks/useIsMobile';
import { WorkbenchBackPill } from '@/components/handbook/HandbookUI';
import { MOBILE_NAV_TOGGLE_EVENT } from '@/components/shell/MobileNavTrigger';
import type { CropWorkbenchTab } from '@/components/CropWorkbenchModal';
import type { FlowerColorId, FlowerFamilyId } from '@/utils/flowerHybrid';

const CropWorkbenchModal = lazy(() =>
  import('@/components/CropWorkbenchModal').then((m) => ({ default: m.CropWorkbenchModal })),
);
const FlowerWorkbenchModal = lazy(() =>
  import('@/components/FlowerWorkbenchModal').then((m) => ({ default: m.FlowerWorkbenchModal })),
);
const CookingWorkbenchModal = lazy(() =>
  import('@/components/CookingWorkbenchModal').then((m) => ({ default: m.CookingWorkbenchModal })),
);
const NeighborWorkbenchModal = lazy(() =>
  import('@/components/NeighborWorkbenchModal').then((m) => ({ default: m.NeighborWorkbenchModal })),
);
const CreatureWorkbenchModal = lazy(() =>
  import('@/components/CreatureWorkbenchModal').then((m) => ({ default: m.CreatureWorkbenchModal })),
);
const StarseaWorkbenchModal = lazy(() =>
  import('@/components/StarseaWorkbenchModal').then((m) => ({ default: m.StarseaWorkbenchModal })),
);
const AggregatorPage = lazy(() => import('@/components/AggregatorPage'));

type PageKey = 'crop' | 'flower' | 'cooking' | 'neighbor' | 'creature' | 'starsea' | 'aggregator';
type NavGroup = 'planning' | 'handbook' | 'community';

interface NavItem {
  key: PageKey;
  labelKey: string;
  fallback: string;
  icon: LucideIcon;
  group: NavGroup;
}

const NAV_ITEMS: readonly NavItem[] = [
  { key: 'crop', labelKey: 'redesign.nav.crop', fallback: '作物与堆肥', icon: Sprout, group: 'planning' },
  { key: 'flower', labelKey: 'redesign.nav.flower', fallback: '花朵杂交', icon: Flower2, group: 'planning' },
  { key: 'cooking', labelKey: 'redesign.nav.cooking', fallback: '料理食谱', icon: ChefHat, group: 'planning' },
  { key: 'neighbor', labelKey: 'handbook.neighbors', fallback: '友邻手册', icon: Users, group: 'handbook' },
  { key: 'creature', labelKey: 'handbook.creatures', fallback: '生物手册', icon: Shell, group: 'handbook' },
  { key: 'starsea', labelKey: 'handbook.starsea', fallback: '星海探索', icon: Sparkles, group: 'handbook' },
  { key: 'aggregator', labelKey: 'redesign.nav.aggregator', fallback: '聚合站', icon: Globe2, group: 'community' },
];

const HOME_PAGE: PageKey = 'crop';
const THEME_STORAGE_KEY = 'handbook-theme';

interface JumpTargets {
  crop: { seq: number; tab: CropWorkbenchTab; seedId: number | null };
  flower: {
    seq: number;
    target: { family: FlowerFamilyId; color: FlowerColorId; openDetail: boolean } | null;
  };
  cooking: { seq: number; recipeId: string | null };
  neighbor: { seq: number; id: string | null };
  creature: { seq: number; id: string | null };
  starsea: { seq: number; isletId: string | null; highlightCreatureId: string | null };
}

const INITIAL_TARGETS: JumpTargets = {
  crop: { seq: 0, tab: 'radiant', seedId: null },
  flower: { seq: 0, target: null },
  cooking: { seq: 0, recipeId: null },
  neighbor: { seq: 0, id: null },
  creature: { seq: 0, id: null },
  starsea: { seq: 0, isletId: null, highlightCreatureId: null },
};

function readStoredTheme(): ThemeMode | 'system' {
  const stored = localStorage.getItem(THEME_STORAGE_KEY);
  return stored === 'light' || stored === 'dark' ? stored : 'system';
}

export default function App() {
  const { t, i18n } = useTranslation();
  const isMobile = useIsMobile();

  const [page, setPage] = useState<PageKey>(HOME_PAGE);
  const [visited, setVisited] = useState<Record<PageKey, boolean>>(
    () => ({ ...Object.fromEntries(NAV_ITEMS.map((item) => [item.key, item.key === HOME_PAGE])) } as Record<PageKey, boolean>),
  );
  const [targets, setTargets] = useState<JumpTargets>(INITIAL_TARGETS);
  const [backStack, setBackStack] = useState<{ page: PageKey; label: string }[]>([]);
  const [themeMode, setThemeMode] = useState<ThemeMode | 'system'>(readStoredTheme);
  // 初始为 system 时必须用解析后的实际模式驱动按钮，否则首次点击只把 system 固定成当前模式，看似不生效
  const resolvedTheme = resolveThemeMode(themeMode);
  const [language, setLanguageState] = useState<SupportedLanguage>(
    () => (i18n.resolvedLanguage ?? i18n.language) as SupportedLanguage,
  );
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const labels = useMemo(() => {
    const map = {} as Record<PageKey, string>;
    for (const item of NAV_ITEMS) map[item.key] = t(item.labelKey, item.fallback);
    return map;
  }, [t]);

  useEffect(() => {
    setVisited((previous) => (previous[page] ? previous : { ...previous, [page]: true }));
  }, [page]);

  useEffect(() => {
    applyTheme(resolveThemeMode(themeMode), 'quece');
    localStorage.setItem(THEME_STORAGE_KEY, themeMode);
    if (themeMode !== 'system') return;
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => applyTheme(resolveThemeMode('system'), 'quece');
    query.addEventListener('change', handler);
    return () => query.removeEventListener('change', handler);
  }, [themeMode]);

  useEffect(() => {
    const open = () => setMobileNavOpen(true);
    window.addEventListener(MOBILE_NAV_TOGGLE_EVENT, open);
    return () => window.removeEventListener(MOBILE_NAV_TOGGLE_EVENT, open);
  }, []);

  useEffect(() => {
    if (!isMobile) setMobileNavOpen(false);
  }, [isMobile]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileNavOpen]);

  const navigateRoot = useCallback((next: PageKey) => {
    setBackStack([]);
    setPage(next);
    setMobileNavOpen(false);
  }, []);

  const jump = useCallback(
    (next: PageKey) => {
      if (next === page) return;
      setBackStack((stack) => [...stack, { page, label: labels[page] }]);
      setPage(next);
      setMobileNavOpen(false);
    },
    [page, labels],
  );

  const popBack = useCallback(() => {
    const last = backStack[backStack.length - 1];
    if (!last) return;
    setPage(last.page);
    setBackStack((stack) => stack.slice(0, -1));
  }, [backStack]);

  const backTop = backStack[backStack.length - 1] ?? null;
  const backBanner: ReactNode = backTop ? (
    <WorkbenchBackPill label={backTop.label} onClick={popBack} />
  ) : null;

  const goHome = useCallback(() => navigateRoot(HOME_PAGE), [navigateRoot]);

  // 跨手册跳转：先更新目标页的跳转参数，再切换页面。
  const openFlower = (family: FlowerFamilyId, color: FlowerColorId) => {
    setTargets((previous) => ({
      ...previous,
      flower: { seq: previous.flower.seq + 1, target: { family, color, openDetail: true } },
    }));
    jump('flower');
  };
  const openCooking = (recipeId: string) => {
    setTargets((previous) => ({
      ...previous,
      cooking: { seq: previous.cooking.seq + 1, recipeId },
    }));
    jump('cooking');
  };
  const openNeighbor = (id: string) => {
    setTargets((previous) => ({ ...previous, neighbor: { seq: previous.neighbor.seq + 1, id } }));
    jump('neighbor');
  };
  const openCreature = (id: string) => {
    setTargets((previous) => ({ ...previous, creature: { seq: previous.creature.seq + 1, id } }));
    jump('creature');
  };
  const openStarsea = (isletId: string, highlightCreatureId?: string) => {
    setTargets((previous) => ({
      ...previous,
      starsea: {
        seq: previous.starsea.seq + 1,
        isletId,
        highlightCreatureId: highlightCreatureId ?? null,
      },
    }));
    jump('starsea');
  };

  const changeLanguage = (next: SupportedLanguage) => {
    setLanguage(next);
    setLanguageState(next);
  };

  const branchFallback = (
    <div
      className="flex-1 min-h-0 flex items-center justify-center bg-bg-canvas text-text-secondary"
      role="status"
    >
      {t('common.loading', '加载中…')}
    </div>
  );

  const navContent = (mobile: boolean) => (
    <nav className="flex-1 min-h-0 overflow-y-auto p-3 flex flex-col gap-4">
      {(
        [
          ['planning', 'redesign.nav.planning', '规划'],
          ['handbook', 'handbook.menu', '星布谷手册'],
          ['community', 'redesign.nav.communityAndTools', '社区与工具'],
        ] as const
      ).map(([group, labelKey, fallback]) => (
        <div key={group} className="space-y-1">
          <div className="px-2 h-5 flex items-center text-[12px] font-semibold text-text-muted">
            {t(labelKey, fallback)}
          </div>
          <div className="space-y-1">
            {NAV_ITEMS.filter((item) => item.group === group).map((item) => {
              const Icon = item.icon;
              const active = page === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => navigateRoot(item.key)}
                  aria-current={active ? 'page' : undefined}
                  className={clsx(
                    'w-full px-2 rounded-[8px] flex items-center gap-2 text-[13px] transition-colors select-none text-left',
                    mobile ? 'h-10' : 'h-8',
                    active
                      ? 'bg-[var(--mp-selected-bg)] text-accent font-semibold'
                      : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary font-medium',
                  )}
                >
                  <Icon
                    className={clsx('w-[18px] h-[18px] shrink-0', active ? 'text-accent' : 'text-text-muted')}
                    strokeWidth={1.75}
                  />
                  <span className="flex-1 min-w-0 truncate">{labels[item.key]}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  const footer = (
    <div className="shrink-0 border-t border-border-chrome px-3 py-2.5 flex flex-col gap-2">
      <button
        type="button"
        onClick={() => setThemeMode(resolvedTheme === 'dark' ? 'light' : 'dark')}
        className="w-full h-8 px-2 rounded-[8px] flex items-center gap-2 text-[13px] text-text-secondary hover:bg-bg-hover hover:text-text-primary transition-colors"
      >
        {resolvedTheme === 'dark' ? (
          <Sun className="w-4 h-4 shrink-0 text-text-muted" strokeWidth={1.75} />
        ) : (
          <Moon className="w-4 h-4 shrink-0 text-text-muted" strokeWidth={1.75} />
        )}
        <span className="flex-1 min-w-0 truncate">
          {resolvedTheme === 'dark' ? t('settings.themeLight', '浅色模式') : t('settings.themeDark', '深色模式')}
        </span>
      </button>
      <label className="w-full h-8 px-2 rounded-[8px] flex items-center gap-2 text-[13px] text-text-secondary hover:bg-bg-hover transition-colors">
        <Globe2 className="w-4 h-4 shrink-0 text-text-muted" strokeWidth={1.75} />
        <span className="sr-only">{t('settings.language', '语言')}</span>
        <select
          aria-label={t('settings.language', '语言')}
          value={language}
          onChange={(event) => changeLanguage(event.target.value as SupportedLanguage)}
          className="flex-1 min-w-0 h-7 bg-transparent text-[13px] text-text-primary outline-none cursor-pointer"
        >
          {Object.keys(SUPPORTED_LANGUAGES).map((code) => (
            <option key={code} value={code}>
              {code}
            </option>
          ))}
        </select>
      </label>
    </div>
  );

  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden bg-bg-canvas text-text-primary">
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {!isMobile && (
          <aside
            aria-label={t('redesign.nav.sidebarLabel', '导航')}
            className="w-[var(--mp-sidebar-width)] shrink-0 bg-bg-chrome border-r border-border-chrome flex flex-col min-h-0 select-none"
          >
            <div className="h-[52px] shrink-0 px-4 border-b border-border-chrome flex items-center gap-2">
              <Sprout className="w-[18px] h-[18px] text-accent" strokeWidth={2} />
              <span className="text-[14px] font-semibold truncate">MaaPetit 手册</span>
            </div>
            {navContent(false)}
            {footer}
          </aside>
        )}

        <main className="flex-1 min-w-0 flex flex-col bg-bg-canvas overflow-hidden relative">
          {visited.crop && (
            <Suspense fallback={page === 'crop' ? branchFallback : null}>
              <CropWorkbenchModal
                open={page === 'crop'}
                variant="page"
                backBanner={page === 'crop' ? backBanner : null}
                onClose={goHome}
                initialTab={targets.crop.tab}
                initialCropSeedId={targets.crop.seedId}
                jumpSeq={targets.crop.seq}
                onJumpToFlower={openFlower}
                onJumpToRecipe={openCooking}
              />
            </Suspense>
          )}
          {visited.flower && (
            <Suspense fallback={page === 'flower' ? branchFallback : null}>
              <FlowerWorkbenchModal
                open={page === 'flower'}
                variant="page"
                backBanner={page === 'flower' ? backBanner : null}
                onClose={goHome}
                initialTarget={targets.flower.target}
                jumpSeq={targets.flower.seq}
                onJumpToNeighbor={openNeighbor}
                onJumpToStarsea={(id) => openStarsea(id)}
              />
            </Suspense>
          )}
          {visited.cooking && (
            <Suspense fallback={page === 'cooking' ? branchFallback : null}>
              <CookingWorkbenchModal
                open={page === 'cooking'}
                variant="page"
                backBanner={page === 'cooking' ? backBanner : null}
                onClose={goHome}
                initialRecipeId={targets.cooking.recipeId}
                jumpSeq={targets.cooking.seq}
                onJumpToNeighbor={openNeighbor}
              />
            </Suspense>
          )}
          {visited.neighbor && (
            <Suspense fallback={page === 'neighbor' ? branchFallback : null}>
              <NeighborWorkbenchModal
                open={page === 'neighbor'}
                variant="page"
                backBanner={page === 'neighbor' ? backBanner : null}
                onClose={goHome}
                initialNeighborId={targets.neighbor.id}
                jumpSeq={targets.neighbor.seq}
                onJumpToRecipe={openCooking}
                onJumpToStarsea={(id) => openStarsea(id)}
              />
            </Suspense>
          )}
          {visited.creature && (
            <Suspense fallback={page === 'creature' ? branchFallback : null}>
              <CreatureWorkbenchModal
                open={page === 'creature'}
                variant="page"
                backBanner={page === 'creature' ? backBanner : null}
                onClose={goHome}
                initialCreatureId={targets.creature.id}
                jumpSeq={targets.creature.seq}
                onJumpToStarsea={openStarsea}
              />
            </Suspense>
          )}
          {visited.starsea && (
            <Suspense fallback={page === 'starsea' ? branchFallback : null}>
              <StarseaWorkbenchModal
                open={page === 'starsea'}
                variant="page"
                backBanner={page === 'starsea' ? backBanner : null}
                onClose={goHome}
                initialIsletId={targets.starsea.isletId}
                initialHighlightCreatureId={targets.starsea.highlightCreatureId}
                jumpSeq={targets.starsea.seq}
                onJumpToCreature={openCreature}
                onJumpToFlower={openFlower}
                onJumpToNeighbor={openNeighbor}
              />
            </Suspense>
          )}
          {visited.aggregator && (
            <div
              className={clsx(
                'flex-1 min-h-0 flex flex-col bg-bg-canvas',
                page !== 'aggregator' && 'hidden',
              )}
            >
              <Suspense fallback={page === 'aggregator' ? branchFallback : null}>
                <AggregatorPage />
              </Suspense>
            </div>
          )}
        </main>
      </div>

      {isMobile && mobileNavOpen && (
        <div className="fixed inset-0 z-[140] flex select-none" data-testid="mobile-nav-drawer">
          <div
            aria-hidden="true"
            onClick={() => setMobileNavOpen(false)}
            className="absolute inset-0 bg-black/45"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={t('redesign.nav.sidebarLabel', '导航')}
            className="relative z-10 w-[min(212px,70vw)] max-w-[100vw] h-full bg-bg-chrome border-r border-border-chrome shadow-[var(--mp-shadow-dialog)] flex flex-col min-h-0"
          >
            <div className="h-[52px] shrink-0 px-3 border-b border-border-chrome flex items-center justify-between gap-2">
              <div className="pl-2 flex items-center gap-2 min-w-0">
                <Menu className="w-[18px] h-[18px] text-accent shrink-0" strokeWidth={1.9} />
                <span className="text-[14px] font-semibold text-text-primary truncate">
                  MaaPetit 手册
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label={t('common.close', '关闭')}
                title={t('common.close', '关闭')}
                className="w-8 h-8 rounded-[8px] inline-flex items-center justify-center text-text-secondary hover:bg-bg-hover hover:text-text-primary transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {navContent(true)}
            {footer}
          </aside>
        </div>
      )}

      <Toaster
        theme={resolveThemeMode(themeMode)}
        position="bottom-center"
        toastOptions={{ className: '!bg-bg-secondary !text-text-primary !border-border' }}
      />
    </div>
  );
}
