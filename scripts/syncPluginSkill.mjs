// Copies the agent skill into the plugin folder. skills/glasslikeui is the one copy to edit: npm
// ships it, and the tests check it. plugin/ is the plugin root that Claude Code, Copilot CLI, Codex
// and Cursor install from GitHub. It holds no package.json or lockfile, so Claude Code has no
// packages to install with it. __tests__/pluginManifests.test.ts fails while the copy is stale.
// Run it with `npm run skill:plugin`.
import { cpSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const from = path.join(root, 'skills', 'glasslikeui');
const to = path.join(root, 'plugin', 'skills', 'glasslikeui');

rmSync(to, { recursive: true, force: true });
cpSync(from, to, { recursive: true });
console.log(`Copied ${path.relative(root, from)} to ${path.relative(root, to)}`);
