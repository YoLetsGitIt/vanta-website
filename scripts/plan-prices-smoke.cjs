// Prices where the visitor is: the pricing, studio and artist pages ask the server for the plans in the browser's
// time zone (GET /public/plans) and show them: A$ + GST in Australia (no lookup), US$ and card-only fees in New York.
// All server calls are faked.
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
      const american = zone === 'America/New_York';
      const text = async selector => (await page.locator(selector).first().textContent()).replace(/\s+/g, ' ');
      // The pages are built with the Australian prices; the visitor's arrive after they load.
      const shows = (selector, want) => page.waitForFunction(([sel, w]) => document.querySelector(sel)?.textContent.includes(w), [selector, want]);

      assert.equal((await page.goto(base + '/pricing/', { waitUntil: 'networkidle' })).status(), 200);
      if (american) await shows('#fees-heading', 'Deposits'), await shows('main', 'US$60');
      const pricing = await text('main');
      if (american) {
        assert.match(pricing, /US\$60a month ?Up to 6 artists\. US\$15 a month for each extra artist\./);
        assert.match(pricing, /Deposits paid by card through Vanta carry a platform fee of 3% \+ US\$0\.50,/);
        assert.doesNotMatch(pricing, /PayID|PayTo|\+ GST|A\$/);
        assert.match(pricing, /Example: a US\$100 deposit ?Deposit ?US\$100\.00 ?Platform fee ?US\$3\.50 ?Client pays ?US\$103\.50/);
        assert.match(pricing, /US\$60 a month for up to 6 artists and US\$15 a month for each artist after that, charged in USD\./);
      } else {
        assert.match(pricing, /A\$60a month \+ GST ?Up to 6 artists\. A\$15 a month \+ GST for each extra artist\./);
        assert.match(pricing, /card or PayTo through Vanta carry a platform fee of 3% \+ A\$0\.50,.*PayID or bank transfer/);
        assert.match(pricing, /Example: an A\$100 deposit ?Deposit ?A\$100\.00 ?Platform fee ?A\$3\.50 ?Client pays ?A\$103\.50/);
        assert.match(pricing, /in Australian dollars plus GST\./);
      }
      // The calculator keeps the currency: 8 artists is 60 + 2 × 15.
      await page.getByRole('button', { name: 'One more artist' }).first().click();
      await page.getByRole('button', { name: 'One more artist' }).first().click();
      await page.getByRole('button', { name: 'One more artist' }).first().click();
      await page.getByRole('button', { name: 'One more artist' }).first().click();
      assert.match(await text('main'), american ? /US\$90a month.*US\$60 \+ 2 extra artists × US\$15/ : /A\$90a month \+ GST.*A\$60 \+ 2 extra artists × A\$15/);

      assert.equal((await page.goto(base + '/studio/', { waitUntil: 'networkidle' })).status(), 200);
      if (american) await shows('#pricing', 'US$60');
      assert.match(await text('#pricing'), american ? /US\$60a month ?Up to 6 artists\. US\$15 a month for each extra artist\./ : /A\$60a month \+ GST ?Up to 6 artists\. A\$15 a month \+ GST for each extra artist\./);

      assert.equal((await page.goto(base + '/artists/', { waitUntil: 'networkidle' })).status(), 200);
      if (american) await shows('#vanta-pro', 'US$20');
      const pro = await text('#vanta-pro');
      assert.match(pro, american ? /US\$20a month · cancel anytime/ : /A\$20a month \+ GST · cancel anytime/);
      assert.match(pro, american ? /Vanta Pro US\$20 a month(?! \+)/ : /Vanta Pro A\$20 a month \+ GST/);

      // One lookup per page (some show the price more than once), none for Australians.
      assert.deepEqual(asked, american ? [zone, zone, zone] : []);
      assert.deepEqual(errors, []);
      console.log(`PASS ${zone}: pricing (calculator, fees, questions), studio and artist pages in ${american ? 'US dollars' : 'Australian dollars + GST'}`);
      await context.close();
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
