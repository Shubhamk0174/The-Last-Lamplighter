import { describe, expect, it } from 'vitest';
import {
  buildAndroidExternalIntentUrl,
  buildIosSafariUrl,
  detectInAppBrowser,
} from '../../src/platform/DeviceShell';

describe('in-app browser detection & escape URLs', () => {
  it('detects Instagram, Facebook, WhatsApp, TikTok, and generic Android WebView', () => {
    expect(
      detectInAppBrowser(
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0.0.0 Mobile Safari/537.36 Instagram 337.0.0.34.93',
      ),
    ).toEqual({ isInApp: true, appName: 'Instagram', isAndroid: true, isIOS: false });

    expect(
      detectInAppBrowser(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21F79 Instagram 337.0.0.21.93',
      ),
    ).toEqual({ isInApp: true, appName: 'Instagram', isAndroid: false, isIOS: true });

    expect(
      detectInAppBrowser(
        'Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 [FBAN/FBIOS;FBAV/450.0]',
      ).isInApp,
    ).toBe(true);

    expect(
      detectInAppBrowser(
        'Mozilla/5.0 (Linux; Android 14; Pixel 7; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0.0.0 Mobile Safari/537.36',
      ),
    ).toEqual({ isInApp: true, appName: null, isAndroid: true, isIOS: false });

    expect(
      detectInAppBrowser(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
      ),
    ).toEqual({ isInApp: true, appName: null, isAndroid: false, isIOS: true });
  });

  it('does not flag standalone Chrome, Safari, iOS CriOS/FxiOS, desktop browsers, or PWAs', () => {
    expect(
      detectInAppBrowser(
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
      ).isInApp,
    ).toBe(false);

    expect(
      detectInAppBrowser(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
      ).isInApp,
    ).toBe(false);

    expect(
      detectInAppBrowser(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0.6478.108 Mobile/15E148 Safari/604.1',
      ).isInApp,
    ).toBe(false);

    expect(
      detectInAppBrowser(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
        true,
      ).isInApp,
    ).toBe(false);

    expect(
      detectInAppBrowser(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      ).isInApp,
    ).toBe(false);
  });

  it('builds valid Android intent and iOS Safari handoff URLs', () => {
    const url = 'https://example.com/game/?ref=ig#start';
    expect(buildAndroidExternalIntentUrl(url, true)).toBe(
      `intent://example.com/game/?ref=ig#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end`,
    );
    expect(buildAndroidExternalIntentUrl('http://192.168.1.5:4173/', false)).toContain(
      'action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;',
    );
    expect(buildIosSafariUrl(url)).toBe('x-safari-https://example.com/game/?ref=ig#start');
  });
});
