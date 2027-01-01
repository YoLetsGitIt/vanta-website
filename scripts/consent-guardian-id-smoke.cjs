// An under-18 client on a consent link: the parent or guardian gives their name, a photo of
// their ID and their signature. The form won't send without the ID; the ID uploads privately
// and its path goes with each form that needs a guardian. Covers studio links and booking
// consent links (bc_ tokens). Serve out/ with clean URLs first; all services are mocked.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.VANTA_PLAYWRIGHT_PATH || 'playwright');
const fillDob = async (page, iso) => { const [y, m, d] = iso.split('-'); const g = page.getByRole('group', { name: 'Date of birth', exact: true }).first(); await g.getByLabel('Day of birth').selectOption(String(+d)); await g.getByLabel('Month of birth').selectOption(String(+m)); await g.getByLabel('Year of birth').selectOption(y); };
const base = process.env.VANTA_BOOKING_TEST_URL || 'http://127.0.0.1:3072';
const studioId = '11111111-1111-4111-8111-111111111111';
const idPath = `ids/${studioId}/33333333-3333-4333-8333-333333333333.jpg`;
const template = { id: 'tmpl-1', name: 'Consent', requires_signature: false, requires_minor_guardian: true, fields: [] };
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const minorDob = (() => { const d = new Date(); d.setFullYear(d.getFullYear() - 16); return d.toISOString().slice(0, 10); })();

(async () => {
  const browser = await chromium.launch();
  try {
    for (const token of ['ct_studio', 'bc_booking']) {
      const context = await browser.newContext({ viewport: { width: 390, height: 900 } });
      const calls = { signs: [], submits: [] };
      const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
      await context.route(/inkspire-backend|storage\.example\.test/, route => {
        const req = route.request(), url = new URL(req.url());
        if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
        const fulfill = route.fulfill.bind(route);
        route = { fulfill: o => fulfill({ ...o, headers: { ...cors, ...(o.headers || {}) } }) };
        if (url.pathname.endsWith('/id-upload-sign')) { calls.signs.push(url.pathname); return route.fulfill({ json: { upload_url: 'https://storage.example.test/id', storage_object_path: idPath } }); }
        if (url.pathname.endsWith('/signature-upload-sign')) return route.fulfill({ json: { uploads: [{ upload_url: 'https://storage.example.test/sig', storage_object_path: `signatures/${studioId}/sig.png` }] } });
        if (url.hostname === 'storage.example.test') return route.fulfill({ status: 200 });
        if (url.pathname.startsWith('/public/') && req.method() === 'GET') return route.fulfill({ json: { studio_id: studioId, studio_name: 'Ink Studio', templates: [template], email: 'c@example.test', booking_consent: token.startsWith('bc_') } });
        if (url.pathname.startsWith('/public/') && req.method() === 'POST') { calls.submits.push(req.postDataJSON()); return route.fulfill({ json: { ok: true } }); }
        return route.fulfill({ json: {} });
      });
      const page = await context.newPage();
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.goto(`${base}/consent?token=${token}`, { waitUntil: 'networkidle' });
      await page.getByLabel('First name', { exact: true }).fill('Young');
      await page.getByLabel('Last name', { exact: true }).fill('Client');
      await page.getByLabel('Phone', { exact: true }).fill('0412 345 678');
      await fillDob(page, minorDob);
      await page.getByText('A parent or legal guardian must give their name and a photo of their ID, and sign below.').waitFor();
      await page.getByLabel('Parent first name').fill('Pat');
      await page.getByLabel('Parent last name').fill('Parent');
      // The parent signs.
      const pad = page.locator('canvas').last();
      await pad.scrollIntoViewIfNeeded();
      const box = await pad.boundingBox();
      await page.mouse.move(box.x + 20, box.y + box.height / 2);
      await page.mouse.down();
      for (let i = 1; i <= 8; i++) await page.mouse.move(box.x + 20 + i * 25, box.y + box.height / 2 + (i % 2 ? 12 : -12));
      await page.mouse.up();
      for (const check of await page.getByRole('checkbox').all()) await check.check();
      // Without the parent's ID, the form doesn't send.
      await page.getByRole('button', { name: 'Submit consent', exact: true }).click();
      await page.getByText('Please add a photo of the parent or guardian’s ID.').waitFor();
      assert.equal(calls.submits.length, 0, 'sent without the guardian’s ID');
      await page.getByLabel('Parent photo ID').setInputFiles({ name: 'parent-id.png', mimeType: 'image/png', buffer: png });
      await page.getByRole('button', { name: 'Submit consent', exact: true }).click();
      await page.getByRole('heading', { name: /Consent recorded|Thank you/i }).waitFor();
      assert.equal(calls.signs[0], token.startsWith('bc_') ? `/public/booking-consent/${token}/id-upload-sign` : `/studios/${studioId}/id-upload-sign`);
      const sub = calls.submits[0].submissions[0];
      assert.equal(sub.is_minor, true);
      assert.equal(sub.guardian_name, 'Pat Parent');
      assert.equal(sub.guardian_photo_id_path, idPath);
      assert.ok(sub.guardian_signature_path, 'the guardian signed');
      assert.deepEqual(errors, []);
      console.log(`PASS guardian photo ID for an under-18 client (${token})`);
      await context.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
