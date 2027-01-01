import { describe, expect, it } from 'vitest';
import { phoneBrowser } from './phone';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15';

describe('phoneBrowser', () => {
  it('knows a chat app’s own browser from Safari', () => {
    expect(phoneBrowser(`${IPHONE} Mobile/15E148 MicroMessenger/8.0.50 Language/zh_CN`, 5)).toBe(
      'inapp',
    );
    expect(phoneBrowser(`${IPHONE} Mobile/15E148 KAKAOTALK 11.0`, 5)).toBe('inapp');
    expect(phoneBrowser(`${IPHONE} Version/18.5 Mobile/15E148 Safari/604.1`, 5)).toBe('safari');
  });
  it('knows an iPad that calls itself a Mac', () => {
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605';
    expect(phoneBrowser(mac, 5)).toBe('safari');
    expect(phoneBrowser(mac, 0)).toBe('none');
  });
  it('offers nothing on an Android phone', () => {
    expect(phoneBrowser('Mozilla/5.0 (Linux; Android 15; Pixel 9) MicroMessenger/8', 5)).toBe(
      'none',
    );
  });
});
