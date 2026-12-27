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

/**
 * Handles mobile/desktop detection, optional desktop fullscreen, and mandatory
 * landscape + fullscreen entry/monitoring on phones that support the Fullscreen API.
 */
export class DeviceShell {
  readonly isMobile: boolean;
  readonly fullscreenSupported: boolean;

  constructor() {
    const uaMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    const coarseOnly =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches &&
      !window.matchMedia('(hover: hover)').matches;
    const smallTouch =
      navigator.maxTouchPoints > 0 && Math.min(window.screen.width, window.screen.height) <= 950;
    this.isMobile = uaMobile || coarseOnly || smallTouch;

    const doc = document as FullscreenDoc;
    const el = document.documentElement as FullscreenEl;
    const fsEnabled = doc.fullscreenEnabled || doc.webkitFullscreenEnabled === true;
    const hasRequest =
      typeof el.requestFullscreen === 'function' ||
      typeof el.webkitRequestFullscreen === 'function';
    this.fullscreenSupported = fsEnabled && hasRequest;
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
   * On iOS Safari (where element fullscreen isn't supported), gates on landscape only.
   */
  needsMobileGate(): boolean {
    if (!this.isMobile) return false;
    if (this.isPortrait()) return true;
    if (this.fullscreenSupported && !this.isFullscreen()) return true;
    return false;
  }

  /** Requests fullscreen (best-effort; never throws or traps desktop/iOS users). */
  async requestFullscreen(): Promise<void> {
    if (!this.fullscreenSupported || this.isFullscreen()) return;
    const el = document.documentElement as FullscreenEl;
    try {
      if (typeof el.requestFullscreen === 'function') {
        await el.requestFullscreen({ navigationUI: 'hide' });
      } else if (typeof el.webkitRequestFullscreen === 'function') {
        await el.webkitRequestFullscreen();
      }
    } catch {
      // Silently ignore rejected fullscreen (e.g., headless browser or user setting).
    }
  }

  /** Requests fullscreen and locks orientation to landscape on mobile devices. */
  async enterMobilePlayMode(): Promise<void> {
    await this.requestFullscreen();
    if (!this.isMobile) return;
    try {
      const orientation = screen.orientation as LockableOrientation | undefined;
      if (typeof orientation?.lock === 'function') {
        await orientation.lock('landscape');
      }
    } catch {
      // Browser may disallow locking outside fullscreen or on iOS Safari.
    }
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
