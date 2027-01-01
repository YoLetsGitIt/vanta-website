// Prices where the visitor is: the pricing, studio and artist pages ask the server for
// the plans in the browser's time zone (GET /public/plans) and show them, A$ + GST in
// Australia (no lookup), US$ in New York. All server calls are faked.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.STUDIO_PLAYWRIGHT_PATH || process.env.VANTA_PLAYWRIGHT_PATH || 'playwright');
const base = process.env.PUBLIC_TEST_URL || 'http://localhost:4174';
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
const us = {
  country: 'US',
  pro: { price: 20, currency: 'USD', plus_gst: false, interval: 'month' },
  studio: { base_seats: 6, base: 60, extra: 15, currency: 'USD', plus_gst: false, interval: 'month' },
  booking_fee: { percent: 3, fixed: 0.5, currency: 'USD' },
};

(async () => {
  const browser = await chromium.launch({ executablePath: executablePath || undefined });
  try {
    for (const zone of ['America/New_York', 'Australia/Melbourne']) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: zone });
      const asked = [];
      await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin === new URL(base).origin) return route.continue();
        if (url.pathname === '/public/plans') {
          asked.push(url.searchParams.get('timezone'));
          return route.fulfill({ json: us, headers: { 'access-control-allow-origin': '*' } });
        }
        return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } });
      });
      const page = await context.newPage(), errors = [];
      page.on('pageerror', error => errors.push(error.message));
      const text = async selector => (await page.locator(selector).first().textContent()).replace(/\s+/g, ' ');
      const american = zone === 'America/New_York';

      assert.equal((await page.goto(base + '/pricing/', { waitUntil: 'networkidle' })).status(), 200);
      // The page is built with the Australian prices; the visitor's arrive after it loads.
      const shows = (selector, amount) => page.waitForFunction(([sel, want]) => document.querySelector(sel)?.textContent.includes(want), [selector, amount]);
      if (american) await shows('main', 'US$60');
      const pricing = await text('main');
      assert.match(pricing, american ? /US\$60 \/ monthIncludes up to 6 artists\.US\$15\/month per additional artist\./ : /A\$60 \/ month \+ GSTIncludes up to 6 artists\.A\$15\/month \+ GST per additional artist\./);
      assert.match(pricing, american ? /booking fee of 3% \+ US\$0\.50,.*On a US\$100 deposit the client pays US\$103\.50 and the studio receives US\$100\./ : /booking fee of 3% \+ A\$0\.50,.*On an A\$100 deposit the client pays A\$103\.50 and the studio receives A\$100\./);

      assert.equal((await page.goto(base + '/studio/', { waitUntil: 'networkidle' })).status(), 200);
      if (american) await shows('#pricing', 'US$60');
      assert.match(await text('#pricing'), american ? /US\$60a monthUp to 6 artists\. US\$15 a month for each extra artist\./ : /A\$60a month \+ GSTUp to 6 artists\. A\$15 a month \+ GST for each extra artist\./);

      assert.equal((await page.goto(base + '/artists/', { waitUntil: 'networkidle' })).status(), 200);
      if (american) await shows('#vanta-pro', 'US$20');
      const pro = await text('#vanta-pro');
      assert.match(pro, american ? /US\$20a month · cancel anytime/ : /A\$20a month \+ GST · cancel anytime/);
      assert.match(pro, american ? /Vanta Pro US\$20 a month(?! \+)/ : /Vanta Pro A\$20 a month \+ GST/);

      // One lookup per page (the artist page shows the price twice), none for Australians.
      assert.deepEqual(asked, american ? [zone, zone, zone] : []);
      assert.deepEqual(errors, []);
      console.log(`PASS ${zone}: pricing, studio and artist pages in ${american ? 'US dollars' : 'Australian dollars + GST'}`);
      await context.close();
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
