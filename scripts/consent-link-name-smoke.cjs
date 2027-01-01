// A consent link the studio sends on its own asks who's signing, like a walk-in: first
// name, last name and date of birth are required before it submits, and a name and date
// of birth the studio already has are filled in. All services are mocked.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.VANTA_PLAYWRIGHT_PATH || 'playwright');
const base = process.env.VANTA_BOOKING_TEST_URL || 'http://127.0.0.1:3072';
const template = { id: 'tmpl-1', name: 'Tattoo consent', requires_signature: false, fields: [] };

(async () => {
  const browser = await chromium.launch();
  try {
    for (const saved of [false, true]) {
      const context = await browser.newContext({ viewport: { width: 390, height: 900 } });
      const submits = [];
      await context.route('https://**', route => {
        const req = route.request(), url = new URL(req.url());
        if (url.pathname.startsWith('/public/consent/') && req.method() === 'GET') return route.fulfill({ json: {
          studio_id: 's1', studio_name: 'Ink Studio', email: 'c@example.test', expires_at: '2099-01-01T00:00:00Z', templates: [template],
          ...(saved ? { signer_name: 'Kirra MacQueen', saved_dob: '1995-03-04' } : {}) } });
        if (url.pathname.startsWith('/public/consent/') && req.method() === 'POST') { submits.push(req.postDataJSON()); return route.fulfill({ json: { ok: true } }); }
        return route.fulfill({ json: {} });
      });
      const page = await context.newPage();
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.goto(`${base}/consent?token=ct_link`, { waitUntil: 'networkidle' });
      const first = page.getByLabel('First name', { exact: true });
      await first.waitFor();
      for (const box of await page.getByRole('checkbox').all()) await box.check();
      if (saved) {
        assert.equal(await first.inputValue(), 'Kirra');
        assert.equal(await page.getByLabel('Last name', { exact: true }).inputValue(), 'MacQueen');
      } else {
        // Nothing entered: it won't submit.
        await page.getByLabel('Phone', { exact: true }).fill('0412 345 678');
      await page.getByRole('button', { name: 'Submit consent', exact: true }).click();
        await page.waitForTimeout(300);
        assert.equal(submits.length, 0, 'submitted without a name');
        await first.fill('Sam');
        await page.getByLabel('Last name', { exact: true }).fill('Lee');
        await page.getByLabel('Phone', { exact: true }).fill('0412 345 678');
        const g = page.getByRole('group', { name: 'Date of birth', exact: true }).first();
        await g.getByLabel('Day of birth').selectOption('2');
        await g.getByLabel('Month of birth').selectOption('1');
        await g.getByLabel('Year of birth').selectOption('1995');
      }
      await page.getByLabel('Phone', { exact: true }).fill('0412 345 678');
      await page.getByRole('button', { name: 'Submit consent', exact: true }).click();
      await page.getByRole('heading', { name: 'Consent recorded' }).waitFor();
      assert.equal(submits.length, 1);
      assert.equal(submits[0].signer_name, saved ? 'Kirra MacQueen' : 'Sam Lee');
      assert.equal(submits[0].dob, saved ? '1995-03-04' : '1995-01-02');
      assert.deepEqual(errors, []);
      console.log(`PASS consent link asks for name and date of birth (${saved ? 'saved' : 'new'} client)`);
      await context.close();
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
