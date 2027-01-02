import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const guard = new URL('../scripts/verify-deploy-source.mjs', import.meta.url);

// A website checkout on main with its own origin (nothing pushed yet).
function checkout(t) {
  const directory = mkdtempSync(join(tmpdir(), 'vanta-deploy-test-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const repository = join(directory, 'source');
  const remote = join(directory, 'origin.git');
  mkdirSync(repository);
  const git = (...args) => execFileSync('git', args, { cwd: repository, stdio: 'pipe' });
  // The guard also waits for GitHub's tests; that part is for real deploys only.
  const check = () => spawnSync(process.execPath, [guard.pathname], { cwd: repository, encoding: 'utf8', env: { ...process.env, SKIP_CI_CHECK: '1' } });
  const commit = (file, text, message) => { writeFileSync(join(repository, file), text); git('add', file); git('commit', '-m', message); };
  git('init', '--bare', remote);
  git('init', '-b', 'main');
  git('config', 'user.name', 'Deployment test');
  git('config', 'user.email', 'deployment-test@example.invalid');
  git('remote', 'add', 'origin', remote);
  return { repository, git, check, commit };
}

test('deployment requires clean source at the published main revision', t => {
  const { repository, git, check } = checkout(t);
  mkdirSync(join(repository, 'out'));
  writeFileSync(join(repository, 'page.js'), 'current design');
  writeFileSync(join(repository, 'out/index.html'), 'generated export');
  git('add', '.');
  git('commit', '-m', 'Current website source');
  git('push', 'origin', 'main', 'main:staging');
  assert.equal(check().status, 0, 'Committed current source can deploy');

  writeFileSync(join(repository, 'out/index.html'), 'rebuilt export');
  assert.equal(check().status, 0, 'Generated output does not block a source release');

  writeFileSync(join(repository, 'page.js'), 'uncommitted design');
  assert.equal(check().status, 1, 'Modified source cannot deploy');
  git('restore', 'page.js');

  writeFileSync(join(repository, 'new-component.js'), 'unsaved source');
  assert.equal(check().status, 1, 'Untracked application files cannot deploy');
  rmSync(join(repository, 'new-component.js'));

  writeFileSync(join(repository, 'page.js'), 'next design');
  git('add', 'page.js');
  git('commit', '-m', 'Next design');
  assert.equal(check().status, 1, 'Source must be pushed before publication');
  git('push', 'origin', 'main', 'main:staging');
  assert.equal(check().status, 0);
  git('reset', '--hard', 'HEAD~1');
  assert.equal(check().status, 1, 'An older checkout cannot overwrite the published design');
});

test('deployment requires everything on main to be on staging', t => {
  const { git, check, commit } = checkout(t);
  commit('page.js', 'first design', 'First design');
  git('push', 'origin', 'main', 'main:staging');
  assert.equal(check().status, 0, 'main and staging level: deploys');

  git('switch', '-c', 'staging');
  commit('page.js', 'staging design', 'Work waiting on staging');
  git('push', 'origin', 'staging');
  git('switch', 'main');
  assert.equal(check().status, 0, 'Newer work on staging does not block a deploy of main');

  commit('fix.js', 'fix', 'Fix straight onto main');
  git('push', 'origin', 'main');
  let result = check();
  assert.equal(result.status, 1, 'A commit straight onto main stops the deploy');
  assert.match(result.stderr, /main has a commit that staging doesn’t have:\n {4}[0-9a-f]+ Fix straight onto main\n/);
  assert.match(result.stderr, /Merge origin\/main into staging, push staging, then deploy again\./);

  git('switch', 'staging');
  git('merge', '--no-edit', 'main');
  git('push', 'origin', 'staging');
  git('switch', 'main');
  assert.equal(check().status, 0, 'Once staging has everything on main, the deploy goes ahead');

  git('switch', 'staging');
  commit('copied.js', 'fix', 'Fix on staging');
  git('push', 'origin', 'staging');
  git('switch', 'main');
  git('cherry-pick', 'staging');
  commit('other.js', 'fix', 'Another fix straight onto main');
  git('push', 'origin', 'main');
  result = check();
  assert.equal(result.status, 1, 'A commit copied over from staging is a different commit, so it stops the deploy too');
  assert.match(result.stderr, /main has 2 commits that staging doesn’t have:\n {4}[0-9a-f]+ Another fix straight onto main\n {4}[0-9a-f]+ Fix on staging\n/);

  git('push', 'origin', '--delete', 'staging');
  result = check();
  assert.equal(result.status, 1, 'Without a staging branch there is nothing to deploy from');
  assert.match(result.stderr, /origin has no staging branch/);
});
