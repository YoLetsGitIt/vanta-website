// Questions marked For minors only on a consent link: shown only for an under-18 client, required ones must be answered, answers go
// with the form; an adult never sees them and sends none. Serve out/ first; services mocked.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.VANTA_PLAYWRIGHT_PATH || 'playwright');
const fillDob = async (page, iso) => { const [y, m, d] = iso.split('-'); const g = page.getByRole('group', { name: 'Date of birth', exact: true }).first(); await g.getByLabel('Day of birth').selectOption(String(+d)); await g.getByLabel('Month of birth').selectOption(String(+m)); await g.getByLabel('Year of birth').selectOption(y); };
const base = process.env.VANTA_BOOKING_TEST_URL || 'http://127.0.0.1:3072';
const studioId = '11111111-1111-4111-8111-111111111111';
const idPath = `ids/${studioId}/33333333-3333-4333-8333-333333333333.jpg`;
const template = { id: 'tmpl-1', name: 'Consent', requires_signature: false, requires_minor_guardian: true,
  fields: [
    { id: 'c-first', type: 'yesno', label: 'Is this your first tattoo?' },
    { id: 'g-head', type: 'heading', label: 'For the parent or guardian', minors_only: true },
    { id: 'g-agree', type: 'yesno', label: 'Do you agree to this tattoo?', required: true, minors_only: true },
    { id: 'g-notes', type: 'text', label: 'Anything we should know?', minors_only: true },
  ] };
const adultDob = '1990-05-05';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const minorDob = (() => { const d = new Date(); d.setFullYear(d.getFullYear() - 16); return d.toISOString().slice(0, 10); })();

(async () => {
  const browser = await chromium.launch(process.env.VANTA_CHROMIUM_EXECUTABLE ? { executablePath: process.env.VANTA_CHROMIUM_EXECUTABLE } : {});
  try {
    for (const minor of [true, false]) {
      const context = await browser.newContext({ viewport: { width: 390, height: 900 } });
      const calls = { submits: [] };
      const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
      await context.route(/inkspire-backend|storage\.example\.test/, route => {
        const req = route.request(), url = new URL(req.url());
        if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
        const fulfill = route.fulfill.bind(route);
        route = { fulfill: o => fulfill({ ...o, headers: { ...cors, ...(o.headers || {}) } }) };
        if (url.pathname.endsWith('/id-upload-sign')) return route.fulfill({ json: { upload_url: 'https://storage.example.test/id', storage_object_path: idPath } });
        if (url.pathname.endsWith('/signature-upload-sign')) return route.fulfill({ json: { uploads: [{ upload_url: 'https://storage.example.test/sig', storage_object_path: `signatures/${studioId}/sig.png` }] } });
        if (url.hostname === 'storage.example.test') return route.fulfill({ status: 200 });
        if (url.pathname.startsWith('/public/') && req.method() === 'GET') return route.fulfill({ json: { studio_id: studioId, studio_name: 'Ink Studio', templates: [template], email: 'c@example.test' } });
        if (url.pathname.startsWith('/public/') && req.method() === 'POST') { calls.submits.push(req.postDataJSON()); return route.fulfill({ json: { ok: true } }); }
        return route.fulfill({ json: {} });
      });
      const page = await context.newPage();
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.goto(`${base}/consent?token=ct_studio`, { waitUntil: 'networkidle' });
      await page.getByLabel('First name', { exact: true }).fill('Young');
      await page.getByLabel('Last name', { exact: true }).fill('Client');
      await page.getByLabel('Phone', { exact: true }).fill('0412 345 678');
      if (!minor) {
        // An adult first types a minor's date of birth and answers, then corrects it.
        await fillDob(page, minorDob);
        await page.getByRole('button', { name: 'Yes', exact: true }).nth(1).click();
        await fillDob(page, adultDob);
        assert.equal(await page.getByText('Do you agree to this tattoo?').count(), 0, 'an adult sees the guardian questions');
        for (const check of await page.getByRole('checkbox').all()) await check.check();
        await page.getByRole('button', { name: 'Submit consent', exact: true }).click();
        await page.getByRole('heading', { name: /Consent recorded|Thank you/i }).waitFor();
        const sub = calls.submits[0].submissions[0];
        assert.equal(sub.is_minor, false);
        assert.equal(sub.answers['g-agree'], undefined, 'guardian answer sent for an adult');
        console.log('PASS guardian questions hidden for an adult');
        await context.close();
        continue;
      }
      await fillDob(page, minorDob);
      await page.getByText('For the parent or guardian').waitFor();
      await page.getByText('Do you agree to this tattoo?').waitFor();
      await page.getByLabel('Parent first name').fill('Pat');
      await page.getByLabel('Parent last name').fill('Parent');
      await page.getByLabel('Parent photo ID').setInputFiles({ name: 'parent-id.png', mimeType: 'image/png', buffer: png });
      const pad = page.locator('canvas').last();
      await pad.scrollIntoViewIfNeeded();
      const box = await pad.boundingBox();
      await page.mouse.move(box.x + 20, box.y + box.height / 2);
      await page.mouse.down();
      for (let i = 1; i <= 8; i++) await page.mouse.move(box.x + 20 + i * 25, box.y + box.height / 2 + (i % 2 ? 12 : -12));
      await page.mouse.up();
      for (const check of await page.getByRole('checkbox').all()) await check.check();
      // The required guardian question blocks sending.
      await page.getByRole('button', { name: 'Submit consent', exact: true }).click();
      await page.getByText('Please fill in: Do you agree to this tattoo?').waitFor();
      assert.equal(calls.submits.length, 0, 'sent without the required guardian answer');
      await page.getByRole('button', { name: 'Yes', exact: true }).nth(1).click();
      await page.getByPlaceholder('Your answer…').last().fill('First tattoo');
      await page.getByRole('button', { name: 'Submit consent', exact: true }).click();
      await page.getByRole('heading', { name: /Consent recorded|Thank you/i }).waitFor();
      const sub = calls.submits[0].submissions[0];
      assert.equal(sub.is_minor, true);
      assert.equal(sub.answers['g-agree'], 'Yes');
      assert.equal(sub.answers['g-notes'], 'First tattoo');
      assert.deepEqual(errors, []);
      console.log('PASS guardian questions for an under-18 client');
      await context.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
