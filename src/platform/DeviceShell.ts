interface FullscreenDoc extends Document {
  webkitFullscreenElement?: Element | null;
  webkitFullscreenEnabled?: boolean;
}

interface FullscreenEl extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

interface LockableOrientation {
  lock?: (orientation: 'landscape' | 'portrait') => Promise<void>;
}

interface NavigatorWithUAData extends Navigator {
  userAgentData?: { mobile?: boolean };
}

export interface InAppBrowserInfo {
  isInApp: boolean;
  appName: string | null;
  isAndroid: boolean;
  isIOS: boolean;
}

const IN_APP_PATTERNS: readonly [RegExp, string][] = [
  [/Instagram/i, 'Instagram'],
  [/FBAN|FBAV|FB_IAB|FBIOS/i, 'Facebook'],
  [/Messenger/i, 'Messenger'],
  [/Barcelona|Threads/i, 'Threads'],
  [/WhatsApp/i, 'WhatsApp'],
  [/BytedanceWebview|TikTok|musical_ly/i, 'TikTok'],
  [/Twitter/i, 'X'],
  [/LinkedInApp/i, 'LinkedIn'],
  [/Snapchat/i, 'Snapchat'],
  [/Telegram/i, 'Telegram'],
  [/Pinterest/i, 'Pinterest'],
  [/Reddit/i, 'Reddit'],
  [/Line\//i, 'LINE'],
  [/MicroMessenger/i, 'WeChat'],
  [/KAKAOTALK/i, 'KakaoTalk'],
  [/Discord/i, 'Discord'],
];

/**
 * Detects embedded social/app WebViews (Instagram, Facebook, WhatsApp, TikTok, etc.)
 * that block landscape lock or fullscreen, without flagging real mobile browsers or PWAs.
 */
export function detectInAppBrowser(
  userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : '',
  isStandalone = typeof navigator !== 'undefined' &&
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone),
): InAppBrowserInfo {
  const isAndroid = /Android/i.test(userAgent);
  const isIOS = /iPhone|iPad|iPod/i.test(userAgent);

  for (const [pattern, appName] of IN_APP_PATTERNS) {
    if (pattern.test(userAgent)) {
      return { isInApp: true, appName, isAndroid, isIOS };
    }
  }

  // Android embedded WebView token (`; wv)`) — standalone Chrome/Firefox/Edge/Samsung never set it.
  if (isAndroid && /; wv\)|\bwv\b/i.test(userAgent)) {
    return { isInApp: true, appName: null, isAndroid, isIOS };
  }

  // iOS embedded WKWebView fallback: lacks `Safari/` and known iOS browser tokens, and not a PWA.
  if (
    isIOS &&
    !isStandalone &&
    !/Safari\//i.test(userAgent) &&
    !/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|Brave/i.test(userAgent)
  ) {
    return { isInApp: true, appName: null, isAndroid, isIOS };
  }

  return { isInApp: false, appName: null, isAndroid, isIOS };
}

/**
 * Builds an Android `intent://` URI that escapes an in-app WebView into Chrome
 * (or the user's available default browser when `preferChrome` is false).
 */
export function buildAndroidExternalIntentUrl(rawUrl: string, preferChrome = true): string {
  const scheme = /^http:\/\//i.test(rawUrl) ? 'http' : 'https';
  // Strip any #hash before appending #Intent;... so Android's Intent.parseUri() never splits early.
  const withoutHash = rawUrl.split('#')[0] ?? rawUrl;
  const stripped = withoutHash.replace(/^https?:\/\//i, '');
  const fallback = encodeURIComponent(rawUrl);
  if (preferChrome) {
    return `intent://${stripped}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${fallback};end`;
  }
  return `intent://${stripped}#Intent;scheme=${scheme};action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;S.browser_fallback_url=${fallback};end`;
}

/** Builds an iOS Safari handoff URL (`x-safari-https://` / `x-safari-http://`). */
export function buildIosSafariUrl(rawUrl: string): string {
  const scheme = /^http:\/\//i.test(rawUrl) ? 'http' : 'https';
  const stripped = rawUrl.replace(/^https?:\/\//i, '');
  return `x-safari-${scheme}://${stripped}`;
}

/**
 * Handles mobile/desktop detection (with runtime touch fallback so real phones in
 * Desktop Site mode, foldables, and quirky Android WebViews always get touch controls),
 * optional desktop fullscreen, and mandatory landscape + fullscreen monitoring on phones.
 */
export class DeviceShell {
  private mobileDetected: boolean;
  private fullscreenRejected = false;
  readonly fullscreenSupported: boolean;

  constructor() {
    const nav = navigator as NavigatorWithUAData;
    const uaDataMobile = nav.userAgentData?.mobile === true;
    const uaMobile = /Android|iPhone|iPad|iPod|Mobile|webOS|BlackBerry|IEMobile|Opera Mini/i.test(
      navigator.userAgent,
    );
    const coarseOnly =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches &&
      !window.matchMedia('(hover: hover)').matches;
    const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    // Use CSS viewport dimensions (innerWidth/innerHeight) rather than screen.width,
    // which some Android WebViews report in physical pixels (e.g. 1080x2400).
    const compactViewport = Math.min(window.innerWidth, window.innerHeight) <= 950;

    this.mobileDetected = uaDataMobile || uaMobile || coarseOnly || (hasTouch && compactViewport);

    const doc = document as FullscreenDoc;
    const el = document.documentElement as FullscreenEl;
    const fsEnabled = doc.fullscreenEnabled || doc.webkitFullscreenEnabled === true;
    const hasRequest =
      typeof el.requestFullscreen === 'function' ||
      typeof el.webkitRequestFullscreen === 'function';
    this.fullscreenSupported = fsEnabled && hasRequest;
  }

  get isMobile(): boolean {
    return this.mobileDetected;
  }

  isFullscreen(): boolean {
    const doc = document as FullscreenDoc;
    return Boolean(doc.fullscreenElement ?? doc.webkitFullscreenElement);
  }

  isPortrait(): boolean {
    return window.innerHeight > window.innerWidth;
  }

  /**
   * True when a mobile player needs to return to landscape/fullscreen before resuming.
   * On iOS Safari or WebViews where fullscreen is rejected/unsupported, gates on landscape only.
   */
  needsMobileGate(): boolean {
    if (!this.mobileDetected) return false;
    if (this.isPortrait()) return true;
    if (this.fullscreenSupported && !this.fullscreenRejected && !this.isFullscreen()) return true;
    return false;
  }

  /** Requests fullscreen (best-effort; never throws or traps desktop/iOS/WebView users). */
  async requestFullscreen(): Promise<void> {
    if (!this.fullscreenSupported || this.isFullscreen()) return;
    const el = document.documentElement as FullscreenEl;
    try {
      if (typeof el.requestFullscreen === 'function') {
        try {
          await el.requestFullscreen({ navigationUI: 'hide' });
        } catch {
          // Retry without options object for older mobile browsers that reject navigationUI.
          await el.requestFullscreen();
        }
      } else if (typeof el.webkitRequestFullscreen === 'function') {
        await el.webkitRequestFullscreen();
      }
      this.fullscreenRejected = false;
    } catch {
      // Remember rejection on mobile WebViews that report fullscreenEnabled=true but block it.
      if (this.mobileDetected) {
        this.fullscreenRejected = true;
      }
    }
  }

  /** Requests fullscreen and locks orientation to landscape on mobile devices. */
  async enterMobilePlayMode(): Promise<void> {
    await this.requestFullscreen();
    if (!this.mobileDetected) return;
    try {
      const orientation = screen.orientation as LockableOrientation | undefined;
      if (typeof orientation?.lock === 'function') {
        await orientation.lock('landscape');
      }
    } catch {
      // Browser may disallow locking outside fullscreen or on iOS Safari.
    }
  }

  /**
   * Runtime safety net: if startup heuristics miss a real phone or tablet (e.g. Desktop Site mode),
   * the very first finger touch activates mobile touch controls immediately.
   */
  onTouchDetected(cb: () => void): () => void {
    if (this.mobileDetected) return () => undefined;

    const cleanup = (): void => {
      window.removeEventListener('pointerdown', onPointer, true);
      window.removeEventListener('touchstart', onTouch, true);
    };
    const activate = (): void => {
      if (this.mobileDetected) return;
      this.mobileDetected = true;
      cleanup();
      cb();
    };
    const onPointer = (event: PointerEvent): void => {
      if (event.pointerType === 'touch') {
        activate();
      }
    };
    const onTouch = (): void => {
      activate();
    };

    window.addEventListener('pointerdown', onPointer, { capture: true, passive: true });
    window.addEventListener('touchstart', onTouch, { capture: true, passive: true });
    return cleanup;
  }

  onEnvironmentChange(cb: () => void): () => void {
    window.addEventListener('resize', cb);
    window.addEventListener('orientationchange', cb);
    document.addEventListener('fullscreenchange', cb);
    document.addEventListener('webkitfullscreenchange', cb);
    return () => {
      window.removeEventListener('resize', cb);
      window.removeEventListener('orientationchange', cb);
      document.removeEventListener('fullscreenchange', cb);
      document.removeEventListener('webkitfullscreenchange', cb);
    };
  }
}
