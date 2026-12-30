// Optional browser regression. Run node check-transparency.cjs with Playwright and its browsers installed.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { chromium, webkit } = require('playwright');

async function check(engine) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.setContent(`
      <style>
        :root { --gl-blur-overlay: 6px; }
        body { margin: 48px; }
        #fixed { position: fixed; top: 7px; left: 11px; }
        .glass-split__pane { height: 160px; }
        .glass-swipe { height: 48px; --gl-swipe-x: 96px; }
      </style>
      <div class="glass-card"><span id="fixed">Fixed</span></div>
      <div class="glass-swipe"><div class="glass-swipe__action">Archive</div></div>
      <div class="glass-split__pane"><div class="glass-split__body">
        <div style="height:500px"></div>
        <div class="glass-sheet-overlay glass-sheet-overlay--contained"><div class="glass-sheet"></div></div>
      </div></div>`);
    const css = readFileSync('glasskit.min.css', 'utf8');
    const session = engine === chromium ? await page.context().newCDPSession(page) : null;
    // WebKit lacks preference emulation. Switch the same rules live via viewport height.
    await page.addStyleTag({ content: session ? css :
      css.replaceAll(/\(prefers-reduced-transparency:\s*reduce\)/g, '(max-height:800px)') });
    for (const theme of ['dark', 'light']) {
      for (const mode of ['glass', 'solid', 'tint', 'reduced', 'glass']) {
        const reduced = mode === 'reduced';
        if (session) {
          await session.send('Emulation.setEmulatedMedia', {
            features: [{ name: 'prefers-reduced-transparency', value: reduced ? 'reduce' : 'no-preference' }],
          });
          assert.equal(await page.evaluate(() => matchMedia('(prefers-reduced-transparency: reduce)').matches), reduced);
        } else {
          await page.setViewportSize({ width: 390, height: reduced ? 780 : 844 });
        }
        const result = await page.evaluate(({ theme, mode }) => {
          const root = document.documentElement;
          root.dataset.theme = theme;
          if (mode === 'reduced') delete root.dataset.surface;
          else root.dataset.surface = mode;
          const get = selector => document.querySelector(selector);
          const filter = selector => {
            const style = getComputedStyle(get(selector));
            return style.backdropFilter || style.webkitBackdropFilter;
          };
          const body = get('.glass-split__body');
          const pane = get('.glass-split__pane');
          const sheet = get('.glass-sheet-overlay');
          body.scrollTop = 0;
          const top = sheet.getBoundingClientRect().top;
          body.scrollTop = 80;
          const fixed = get('#fixed').getBoundingClientRect();
          return {
            filters: ['.glass-card', '.glass-split__pane', '.glass-swipe__action'].map(filter),
            overlay: filter('.glass-sheet-overlay'),
            swipeWidth: get('.glass-swipe__action').getBoundingClientRect().width,
            fixed: [fixed.left, fixed.top],
            anchored: body.scrollTop === 80 && sheet.offsetParent === pane && sheet.getBoundingClientRect().top === top,
          };
        }, { theme, mode });
        const context = JSON.stringify({ theme, mode, result });
        assert.ok(result.anchored, context);
        assert.ok(result.swipeWidth > 0, context);
        assert.equal(result.overlay, reduced ? 'none' : 'blur(6px)', context);
        if (mode === 'glass') {
          assert.ok(result.filters.every(value => value?.includes('blur(')), context);
          assert.notDeepEqual(result.fixed, [11, 7], context);
        } else {
          assert.deepEqual(result.filters, ['none', 'none', 'none'], context);
          assert.deepEqual(result.fixed, [11, 7], context);
        }
      }
    }
    console.log(engine.name(), browser.version(), 'passed');
  } finally {
    await browser.close();
  }
}

(async () => {
  for (const engine of [chromium, webkit]) await check(engine);
})();
