// Publishes dist/ as ONE commit, force-pushed to the gh-pages branch, so old ciphertext does not pile up.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BRANCH = 'gh-pages';
const dist = join(APP, 'dist');
if (!existsSync(join(dist, 'index.html'))) throw new Error('Nothing to publish: run "npm run build" first.');

const remote = process.env.PUBLISH_REMOTE
  || execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: APP, encoding: 'utf8' }).trim();
const work = mkdtempSync(join(tmpdir(), 'public-artifact-'));
const git = (...args) => execFileSync('git', args, { cwd: work, stdio: 'inherit' });
try {
  cpSync(dist, work, { recursive: true });
  git('init', '-q', '-b', BRANCH);
  git('add', '-A');
  git('commit', '-q', '-m', 'Publish site');
  git('push', '--force', remote, BRANCH); // asks for the SSH passphrase if the key has one
  console.log(`Published to ${BRANCH} of ${remote}`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
