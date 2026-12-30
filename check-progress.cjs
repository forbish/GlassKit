// Run with Playwright and Chromium available: node --test check-progress.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

test('forced colours keep the progress fill distinct from its track', async () => {
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
  try {
    for (const colorScheme of ['light', 'dark']) {
      const page = await browser.newPage({ colorScheme, forcedColors: 'active', reducedMotion: 'reduce' });
      await page.setContent(`<html data-theme="${colorScheme}"><body class="glass-bg"></body></html>`);
      await page.addStyleTag({ path: 'glasskit.css' });
      for (const variant of ['', 'success', 'warning', 'neutral', 'error', 'indeterminate']) {
        const { fillColor, trackColor, image, highlight } = await page.evaluate(tone => {
          document.body.innerHTML = `<span style="forced-color-adjust:none;color:Highlight"></span><div class="glass-progress ${tone ? 'glass-progress--' + tone + ' glass-progress--tinted' : ''}">
            <div class="glass-progress__track"><div class="glass-progress__fill" style="width:50%"></div></div>
          </div>`;
          const track = document.querySelector('.glass-progress__track');
          const fill = getComputedStyle(track.firstElementChild);
          return {
            fillColor: fill.backgroundColor,
            trackColor: getComputedStyle(track).backgroundColor,
            image: fill.backgroundImage,
            highlight: getComputedStyle(document.querySelector('span')).color,
          };
        }, variant);
        assert.equal(fillColor, highlight, colorScheme + ' ' + variant);
        assert.notEqual(fillColor, trackColor);
        assert.equal(image, 'none');
      }
    }
  } finally {
    await browser.close();
  }
});
