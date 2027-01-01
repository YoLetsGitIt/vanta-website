// Local static site only; every identity/account endpoint is mocked.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.VANTA_PLAYWRIGHT_PATH || 'playwright');
const base = process.env.VANTA_BOOKING_TEST_URL || 'http://127.0.0.1:3020';
const backend = 'https://inkspire-backend-xa2a.onrender.com';
const authHost = 'aznxvdnpvbcofaqxgmtu.supabase.co';
const artistId = '11111111-1111-4111-8111-111111111111';
const auth = { access_token: 'test-access-token', refresh_token: 'test-refresh-token', expires_at: 4102444800, expires_in: 3600, token_type: 'bearer', user: { id: '22222222-2222-4222-8222-222222222222', email: 'client@example.test', role: 'authenticated', aud: 'authenticated', user_metadata: { full_name: 'Test client' } } };

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.VANTA_CHROMIUM_PATH });
  try {
    for (const scenario of ['signup-google', 'booking-google', 'booking-username-google', 'booking-username-apple-slash', 'existing-booking-google', 'studio-google', 'confirm-apple', 'provider-unavailable', 'cancelled', 'profile-failure', 'profile-unauthorized', 'existing-signup','signup-email']) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      await context.addInitScript(() => { sessionStorage.setItem('vanta-intro-seen', 'true'); });
      const page = await context.newPage();
      let created = ['existing-signup', 'existing-booking-google'].includes(scenario), creations = 0, exchanges = 0, starts = 0, signupCompletions = 0;
      await context.route('**/*', async route => {
        const request = route.request(); const url = new URL(request.url());
        if (url.origin === new URL(base).origin) return route.continue();
        if (url.hostname === authHost) {
          if (url.pathname.endsWith('/authorize')) {
            starts++;
            assert.equal(url.searchParams.get('provider'), scenario.includes('apple') ? 'apple' : 'google');
            assert.equal(url.searchParams.get('redirect_to'), base + '/auth/callback');
            assert.equal(url.searchParams.get('code_challenge_method').toLowerCase(), 's256');
            assert(url.searchParams.get('code_challenge').length >= 40);
            if (scenario === 'provider-unavailable') return route.fulfill({ status: 400, json: { msg: 'Unsupported provider: missing OAuth secret' } });
            return route.fulfill({ status: 302, headers: { location: base + (scenario.endsWith('-slash') ? '/auth/callback/' : '/auth/callback') + '?code=fixture-code' } });
          }
          if (url.pathname.endsWith('/signup')) {
            assert.equal(request.postDataJSON().data.signup_referral_code,'ABC234');
            return route.fulfill({json:auth});
          }
          if (url.pathname.endsWith('/token')) {
            exchanges++;
            const body = request.postDataJSON();
            if (scenario !== 'signup-email') { assert.equal(body.auth_code, 'fixture-code'); assert(body.code_verifier.length >= 40); }
            return route.fulfill({ json: auth });
          }
          return route.fulfill({ json: { user: auth.user } });
        }
        if (url.origin === backend) {
          // Match the deployed router: /users/me is treated as /users/{id}.
          if (url.pathname === '/users' && request.method() === 'POST') { creations++; created = true; return route.fulfill({ status: 201, json: { id: auth.user.id, name: 'Test client', termsAcceptedVersion: '1.0' } }); }
          if (url.pathname === '/users/me') return route.fulfill({ status: 400, json: { error: 'Invalid user ID format' } });
          if (url.pathname === '/auth/users/me' && request.method() === 'GET') {
            assert.equal(request.headers().authorization, 'Bearer test-access-token');
            if (scenario === 'profile-unauthorized') return route.fulfill({ status: 401, json: { error: 'Unauthorized' } });
            if (scenario === 'profile-failure') return route.fulfill({ status: 500, json: { error: 'Temporary failure' } });
            return route.fulfill({ status: created ? 200 : 404, json: created ? { id: auth.user.id, name: 'Test client', termsAcceptedVersion: '1.0' } : { error: 'User not found' } });
          }
          if (url.pathname === '/referral/signup') {
            signupCompletions++;
            assert.equal(request.postDataJSON().code, ['signup-google','signup-email'].includes(scenario) ? 'ABC234' : '');
            return route.fulfill({json:{status:'completed'}});
          }
          if (url.pathname === '/auth/users/me' && request.method() === 'POST') {
            assert.equal(request.headers().authorization, 'Bearer test-access-token');
            creations++; created = true;
            assert.equal(request.postDataJSON().termsAcceptedVersion, '1.0');
            return route.fulfill({ status: 201, json: { id: auth.user.id, name: 'Test client', termsAcceptedVersion: '1.0' } });
          }
          if (url.pathname === '/artists/by-username/vanta.app') return route.fulfill({ json: { artist_id: artistId } });
          if (url.pathname === `/artists/${artistId}`) return route.fulfill({ json: { id: artistId, name: 'Test artist', studios: [] } });
          if (url.pathname.endsWith('/referral-code')) return route.fulfill({ json: {} });
          if (url.pathname.endsWith('/work-schedule')) return route.fulfill({ json: { schedule: [] } });
          if (url.pathname === '/booking/studio-token') return route.fulfill({ json: { studio: { id: 'studio-test', name: 'Test studio', timezone: 'UTC' }, booking: { id: 'booking-test', status: 'pending', artist_id: artistId, duration_minutes: 60 }, artists: [{ id: artistId, name: 'Test artist' }] } });
          if (url.pathname === '/booking/studio-token/slots') return route.fulfill({ json: { timezone: 'UTC', mode: 'all', days: [] } });
          if (url.pathname.startsWith('/bookings/')) return route.fulfill({ json: { id: 'booking-test', status: 'pending', proposed_time_primary: '2099-01-01T03:00:00Z', session_type: 'small', deposit_required: false } });
          return route.fulfill({ json: {} });
        }
        return route.abort();
      });

      if (scenario === 'cancelled') {
        await page.goto(base + '/auth/callback?error=access_denied');
        await page.getByText('Sign-in was not completed. Please return and try again.').waitFor();
        assert.equal(creations, 0);
      } else {
        const path = scenario.startsWith('booking-username-') ? `/bookings${scenario.endsWith('-slash') ? '/' : ''}?artist=vanta.app` : ['booking-google', 'existing-booking-google'].includes(scenario) ? `/bookings?artist=${artistId}` : scenario === 'studio-google' ? '/booking/_?token=studio-token' : scenario === 'confirm-apple' ? '/bookings/_/confirm?id=booking-test' : ['signup-google', 'existing-signup', 'signup-email'].includes(scenario) ? '/signup?ref=ABC234' : '/signup'; // the code comes from an artist's invite link, never typed
        const response = await page.goto(base + path, { waitUntil: 'networkidle' });
        assert.equal(response.status(), 200, 'Booking and auth routes must resolve on the static host');
        assert.equal(await page.getByLabel(/referral code/i).count(), 0, 'No referral code field to type into');
        if (scenario === 'signup-email') {
          await page.getByLabel('Name',{exact:true}).fill('Test client');
          await page.getByLabel('Email',{exact:true}).fill('client@example.test');
          await page.getByLabel('Password',{exact:true}).fill('local-test-password');
          await page.getByRole('checkbox').check();
          await page.getByRole('button',{name:'Create account with email',exact:true}).click();
          await page.getByRole('heading',{name:'You’re signed in'}).waitFor();
          assert.equal(signupCompletions,1); assert.equal(creations,1);
          assert.equal(await page.getByLabel('Artist referral code (optional)',{exact:true}).count(),0);
          await context.close();console.log('PASS:',scenario);continue;
        }
        const provider = scenario.includes('apple') ? 'Apple' : 'Google';
        const button = page.getByRole('button', { name: `Continue with ${provider}`, exact: true });
        // The artist booking form comes first; signing in is the "Have a Vanta account? Sign in" link.
        if (path.startsWith('/bookings?') || path.startsWith('/bookings/?')) {
          await page.getByText('Have a Vanta account?').waitFor();
          await page.getByRole('button', { name: 'Sign in', exact: true }).click();
        }
        await button.waitFor();
        if (scenario === 'studio-google') await page.getByRole('button', { name: 'Create account', exact: true }).first().click();
        // Booking links show the terms beside Apple/Google (guest is the main action), so no checkbox first.
        const bookingLink = scenario.startsWith('booking-') || scenario === 'existing-booking-google';
        if (bookingLink) await page.getByText('By continuing with Apple or Google, you agree to the', { exact: false }).waitFor();
        if (scenario !== 'confirm-apple' && !bookingLink) {
          await button.click();
          await page.getByText('Please agree to the Terms of Use and Privacy Policy above.').waitFor();
          assert.equal(starts, 0, 'Terms gating must happen before the OAuth request');
          await page.getByRole('checkbox').check();
        }
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'Auth page overflow');
        if (scenario === 'signup-google') { await page.locator('main').evaluate(node => { node.scrollTop = 0; }); await page.screenshot({ path: require('node:path').join(require('node:os').tmpdir(), 'vanta-website-signup-mobile.png'), fullPage: true }); }
        await button.click();
        if (scenario === 'provider-unavailable') {
          await page.getByText('Google sign-in is temporarily unavailable. Please use email or try again later.').waitFor();
          await page.getByRole('button', { name: 'Create account with email', exact: true }).waitFor();
          assert.equal(exchanges, 0);
        } else if (['profile-failure', 'profile-unauthorized'].includes(scenario)) {
          await page.getByText('Unable to load your Vanta account. Please try again.').waitFor();
          assert.equal(creations, 0, 'A profile lookup failure must not create a new account');
        } else {
          if (scenario === 'confirm-apple') {
            await page.getByRole('heading', { name: 'Finish creating your account' }).waitFor();
            assert.equal(creations, 0);
            await page.getByRole('checkbox').check();
            await page.getByRole('button', { name: 'Create account', exact: true }).click();
          }
          if (['signup-google','existing-signup'].includes(scenario)) { await page.getByRole('heading', { name: 'You’re signed in' }).waitFor(); assert.equal(await page.getByLabel('Artist referral code (optional)',{exact:true}).count(),0); }
          if (scenario.startsWith('booking-') || scenario === 'existing-booking-google') {
            await page.getByRole('heading', { name: 'What appointment would you like?' }).waitFor();
            await page.getByText('Test artist', { exact: true }).first().waitFor();
          }
          if (scenario === 'studio-google') await page.getByRole('heading', { name: 'Choose a date', exact: true }).waitFor();
          if (scenario === 'confirm-apple') await page.getByRole('heading', { name: 'Choose your time' }).waitFor();
          assert.equal(new URL(page.url()).pathname.replace(/\/$/, ''), new URL(base + path).pathname.replace(/\/$/, ''));
          // Back where they started (signin=1 only marks that they chose to sign in).
          const back = new URL(page.url()); back.searchParams.delete('signin');
          assert.equal(back.search, new URL(base + path).search);
          assert.equal(exchanges, 1);
          assert.equal(creations, ['existing-signup', 'existing-booking-google'].includes(scenario) ? 0 : 1);
          assert.equal(signupCompletions, ['existing-signup', 'existing-booking-google'].includes(scenario) ? 0 : 1);
        }
      }
      console.log('PASS:', scenario);
      await context.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
