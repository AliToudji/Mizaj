interface TelegramWebApp {
  initData: string;
  initDataUnsafe?: {
    user?: {
      id: number;
      first_name: string;
      last_name?: string;
      username?: string;
      photo_url?: string;
    };
  };
  colorScheme?: 'light' | 'dark';
  themeParams?: Record<string, string>;
  ready(): void;
  expand(): void;
  setHeaderColor?(color: string): void;
  setBackgroundColor?(color: string): void;
  setBottomBarColor?(color: string): void;
  onEvent?(event: string, handler: () => void): void;
  offEvent?(event: string, handler: () => void): void;
  openTelegramLink?(url: string): void;
  openLink?(url: string, options?: { try_instant_view?: boolean }): void;
  HapticFeedback?: {
    impactOccurred?(style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft'): void;
    notificationOccurred?(type: 'error' | 'success' | 'warning'): void;
    selectionChanged?(): void;
  };
  disableVerticalSwipes?(): void;
  enableVerticalSwipes?(): void;
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

export function getTelegram(): TelegramWebApp | null {
  return window.Telegram?.WebApp ?? null;
}

export function getInitData(): string {
  const fromTelegram = getTelegram()?.initData?.trim();
  if (fromTelegram) return fromTelegram;

  try {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const fromHash = hash.get('tgWebAppData');
    if (fromHash) return decodeURIComponent(fromHash);

    const search = new URLSearchParams(window.location.search);
    const fromQuery = search.get('tgWebAppData');
    if (fromQuery) return fromQuery;
  } catch {
    // Ignore malformed URLs.
  }

  return '';
}

export function isTelegramEnvironment(): boolean {
  return Boolean(getTelegram()?.initData);
}

function applyTheme(scheme: 'light' | 'dark'): void {
  document.documentElement.dataset.theme = scheme;
}

export function initTelegram(): TelegramWebApp | null {
  const tg = getTelegram();
  if (!tg) {
    const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
    applyTheme(prefersDark ? 'dark' : 'light');
    return null;
  }

  try {
    tg.ready();
    tg.expand();
    tg.setHeaderColor?.('#008069');
    tg.setBackgroundColor?.(tg.colorScheme === 'dark' ? '#0b141a' : '#efeae2');
    tg.setBottomBarColor?.(tg.colorScheme === 'dark' ? '#111b21' : '#ffffff');
  } catch {
    // Telegram may reject colors on older clients.
  }

  applyTheme(tg.colorScheme === 'dark' ? 'dark' : 'light');
  tg.onEvent?.('themeChanged', () => {
    applyTheme(tg.colorScheme === 'dark' ? 'dark' : 'light');
    try {
      tg.setBackgroundColor?.(tg.colorScheme === 'dark' ? '#0b141a' : '#efeae2');
      tg.setBottomBarColor?.(tg.colorScheme === 'dark' ? '#111b21' : '#ffffff');
    } catch {
      // Ignore.
    }
  });

  return tg;
}

export function haptic(type: 'light' | 'medium' | 'success' | 'error' = 'light'): void {
  const feedback = getTelegram()?.HapticFeedback;
  if (!feedback) return;
  try {
    if (type === 'success') feedback.notificationOccurred?.('success');
    else if (type === 'error') feedback.notificationOccurred?.('error');
    else feedback.impactOccurred?.(type);
  } catch {
    // Ignore.
  }
}

export function openTelegramLink(url: string): void {
  const tg = getTelegram();
  if (tg?.openTelegramLink) {
    tg.openTelegramLink(url);
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function openExternalLink(url: string): void {
  const tg = getTelegram();
  if (tg?.openLink) {
    tg.openLink(url);
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export async function shareLink(title: string, url: string): Promise<'shared' | 'copied'> {
  if (navigator.share) {
    try {
      await navigator.share({ title, url });
      return 'shared';
    } catch {
      // User cancelled or sharing is unavailable.
    }
  }
  await navigator.clipboard.writeText(url);
  return 'copied';
}
