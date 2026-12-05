// Writes the skill example fixtures. Run with `npm run skill:examples` after editing an example
// in skills/glasslikeui. agentSkill.test.ts fails while the fixtures are out of date.
import { readdirSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { FIXTURE_DIR, skillFixtures } from './skillExamples.ts';

function markdownFiles(dir) {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) return markdownFiles(path);
		return entry.name.endsWith('.md') ? [path] : [];
	});
}

const docs = Object.fromEntries(
	markdownFiles('skills/glasslikeui').map((path) => [`/${path}`, readFileSync(path, 'utf8')])
);
const components = readdirSync('src/lib/components', { withFileTypes: true })
	.filter((entry) => entry.isDirectory())
	.flatMap((entry) => {
		const barrel = readFileSync(join('src/lib/components', entry.name, 'index.ts'), 'utf8');
		return [...barrel.matchAll(/export \{ default as (\w+) \}/g)].map((match) => match[1]);
	});

rmSync(FIXTURE_DIR, { recursive: true, force: true });
mkdirSync(FIXTURE_DIR, { recursive: true });
const fixtures = skillFixtures(docs, components);
for (const [path, contents] of Object.entries(fixtures)) writeFileSync(path, contents);
console.log(`Wrote ${Object.keys(fixtures).length} fixtures to ${FIXTURE_DIR}`);
