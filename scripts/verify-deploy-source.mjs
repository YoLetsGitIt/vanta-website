import { execFileSync } from 'node:child_process';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

try {
  // Generated exports are rebuilt below; application source must be committed.
  const changes = git('status', '--porcelain', '--untracked-files=all', '--', '.', ':!out');
  if (changes) throw new Error('Commit and push the website source before deploying. Uncommitted source could be lost in the next release.');

  const head = git('rev-parse', 'HEAD');
  const remote = git('ls-remote', 'origin', 'refs/heads/main').split(/\s+/)[0];
  if (!remote || head !== remote) throw new Error('Deploy from the latest committed origin/main. This checkout differs from the production source.');

  // Changes go onto staging first, and a deploy merges staging into main. A commit that
  // reaches main any other way (straight onto main, or copied over from staging) leaves
  // staging behind, and the next merge conflicts. So everything on main must be on staging.
  const staging = git('ls-remote', 'origin', 'refs/heads/staging').split(/\s+/)[0];
  if (!staging) throw new Error('origin has no staging branch. Changes go onto staging first, and a deploy merges staging into main.');
  git('fetch', '--quiet', '--no-tags', 'origin', '+refs/heads/staging:refs/remotes/origin/staging');
  const missing = git('log', '--format=%h %s', `${staging}..${head}`).split('\n').filter(Boolean);
  if (missing.length) {
    const listed = missing.slice(0, 10).map(commit => `\n    ${commit}`).join('') + (missing.length > 10 ? `\n    …and ${missing.length - 10} more` : '');
    throw new Error(`main has ${missing.length === 1 ? 'a commit' : `${missing.length} commits`} that staging doesn’t have:${listed}
  Changes go onto staging first, and a deploy merges staging into main. Merge origin/main into staging, push staging, then deploy again.`);
  }

  console.log(`Deployment source verified: ${head.slice(0, 12)}`);
  // Publish only what GitHub's tests passed (.github/workflows/tests.yml).
  if (process.env.SKIP_CI_CHECK !== '1') {
    const waitForCI = new URL('./wait-for-ci.mjs', import.meta.url).pathname;
    try { execFileSync(process.execPath, [waitForCI, 'tests.yml', head], { stdio: 'inherit' }); }
    catch { throw new Error('the tests on GitHub didn’t pass for this commit.'); }
  }
} catch (error) {
  console.error(`Deployment stopped: ${error.message}`);
  process.exitCode = 1;
}
