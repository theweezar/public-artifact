import { describe as suite, expect, it } from 'vitest';
import { canvasScale, fileName, groupByHeight } from '../src/lib/pdf.js';
import { deriveKey, newSalt, open, opaqueId, seal } from '../src/lib/vault.js';
import { loadSession, saveSession, SESSION_MS, STORE_KEY } from '../src/lib/session.js';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { prepareArticle, readSite } from '../scripts/prepare.mjs';

const memory = () => {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) };
};

suite('encryption', () => {
  it('opens with the right login only', async () => {
    const salt = newSalt();
    const key = await deriveKey('Reader', 'a-long-test-password-123', salt);
    const sealed = await seal('<h1>Bí mật 秘密</h1>', key);
    expect(sealed).not.toContain('h1');
    expect(await open(sealed, await deriveKey(' reader ', 'a-long-test-password-123', salt), salt)).toBe('<h1>Bí mật 秘密</h1>');
    await expect(open(sealed, await deriveKey('reader', 'another-password-4567890', salt), salt)).rejects.toThrow('Wrong key');
    await expect(open(sealed, await deriveKey('someone', 'a-long-test-password-123', salt), salt)).rejects.toThrow('Wrong key');
    expect(await opaqueId(key, 'folder/file.html')).toMatch(/^[0-9a-f]{16}$/);
  }, 30_000);
});

suite('sign-in expiry', () => {
  it('lasts one day', () => {
    const storage = memory();
    saveSession('abc', 's', 1000, storage);
    expect(loadSession('s', 1000 + SESSION_MS - 1, storage)?.key).toBe('abc');
    expect(loadSession('s', 1000 + SESSION_MS, storage)).toBeNull();
    expect(storage.getItem(STORE_KEY)).toBeNull();
  });

  it('rejects another salt, a stretched expiry and junk', () => {
    const storage = memory();
    saveSession('abc', 's', 1000, storage);
    expect(loadSession('other', 1001, storage)).toBeNull();
    storage.setItem(STORE_KEY, JSON.stringify({ key: 'abc', salt: 's', expires: 1000 + 10 * SESSION_MS }));
    expect(loadSession('s', 1000, storage)).toBeNull();
    storage.setItem(STORE_KEY, 'not json');
    expect(loadSession('s', 1000, storage)).toBeNull();
  });
});

suite('PDF', () => {
  it('makes a safe file name', () => {
    expect(fileName('[HROI] A / B: "C"?')).toBe('[HROI] A B C.pdf');
    expect(fileName('//')).toBe('article.pdf');
  });

  it('splits a long article between blocks', () => {
    expect(groupByHeight([4, 4, 4, 12, 1], 9)).toEqual([[0, 1], [2], [3], [4]]);
    expect(groupByHeight([], 9)).toEqual([]);
  });

  it('keeps the canvas within browser limits', () => {
    expect(canvasScale(800, 1000)).toBe(2);
    const scale = canvasScale(1000, 60_000);
    expect(60_000 * scale).toBeLessThanOrEqual(32_000);
    expect(1000 * 60_000 * scale * scale).toBeLessThanOrEqual(16_000_001);
  });
});

suite('article preparation', () => {
  const html = '<head><link rel="stylesheet" href="../main.css"></head><body><a href="index.html">Back</a><a href="#x">x</a></body>';

  it('inlines the styles and rewires Back', () => {
    const page = prepareArticle(html, '/* <link href="../main.css"> */a{content:"$&"}');
    expect(page).toContain('a{content:"$&"}');
    expect(page).toContain('href="#" data-app-back');
    expect(page).not.toContain('main.css');
  });

  it('swaps the Mermaid CDN script for the local copy', () => {
    const cdn = '<script src="https://cdnjs.cloudflare.com/ajax/libs/mermaid/10.9.1/mermaid.min.js"></script>';
    const page = prepareArticle(html.replace('<body>', `<body>${cdn}`), '');
    expect(page).toContain('<script src="__MERMAID_URL__">');
    expect(page).not.toContain('cdnjs');
    expect(page.indexOf('mermaid.run=')).toBeGreaterThan(page.indexOf('__MERMAID_URL__'));
  });

  it('links the fonts after the article styles', () => {
    const page = prepareArticle(html, 'a{}');
    expect(page.indexOf('__FONTS_URL__')).toBeGreaterThan(page.indexOf('</style>'));
    expect(page.indexOf('__FONTS_URL__')).toBeLessThan(page.indexOf('</head>'));
    expect(page).not.toContain('mermaid.run');
  });

  it('refuses other outside scripts', () => {
    expect(() => prepareArticle(html.replace('<body>', '<body><script src="https://example.com/x.js"></script>'), '')).toThrow('outside address');
  });

  it('points local images at the public copy', () => {
    const page = prepareArticle(html.replace('<body>', '<body><img src="map.webp" alt="">'), '', '#/', (file) => `images/abc-${file}`);
    expect(page).toContain('<img src="__SITE_URL__images/abc-map.webp" alt="">');
  });

  it('refuses references it cannot carry over', () => {
    expect(() => prepareArticle(html.replace('#x', 'picture.png'), '')).toThrow('picture.png');
  });
});

suite('site hierarchy', () => {
  it('reads article names and languages from the index pages, and refuses unlisted files', () => {
    const root = mkdtempSync(join(tmpdir(), 'site-'));
    try {
      mkdirSync(join(root, 'one'));
      writeFileSync(join(root, 'index.html'), '<ul><li><a href="one/">First &amp; only</a></li></ul>');
      writeFileSync(join(root, 'one', 'index.html'), '<ul><li><a href="one-en.html" hreflang="en">English (en)</a></li><li class="na">日本語 (ja) <span>— not available yet</span></li></ul>');
      writeFileSync(join(root, 'one', 'one-en.html'), '<title>One</title>');
      expect(readSite(root)).toEqual([{
        folder: 'one',
        name: 'First & only',
        locales: [{ label: 'English (en)', file: 'one-en.html' }, { label: '日本語 (ja)', file: null }],
      }]);
      writeFileSync(join(root, 'one', 'one-vi.html'), '<title>Một</title>');
      expect(() => readSite(root)).toThrow('one/one-vi.html');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
