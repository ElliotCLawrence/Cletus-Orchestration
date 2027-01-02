// The user's saved choices that Efficient must follow. `node configure.cjs` in the suite's checkout writes them.
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const KNOWN = ['codex', 'claude', 'agy'];
const POLICIES = ['noreply', 'existing', 'ask'];

// No file means nothing was chosen. A file that cannot be read is an error, so a choice is never skipped by accident.
export function readSettings(home = homedir()) {
  const file = join(home, '.config', 'herdr-orchestration', 'preferences.json');
  let text;
  try { text = readFileSync(file, 'utf8'); } catch (e) {
    if (e.code === 'ENOENT') return { platforms: KNOWN };
    throw Error(`Your saved settings could not be read (${e.code}): ${file}`);
  }
  let saved;
  try { saved = JSON.parse(text); } catch { /* reported below */ }
  const platforms = saved?.platforms;
  const gitPrivacy = saved?.gitPrivacy ?? 'ask'; // older settings have none, and configure.cjs treats that as ask
  if (!Array.isArray(platforms) || !platforms.length || platforms.some((p) => !KNOWN.includes(p)) || !POLICIES.includes(gitPrivacy)) {
    throw Error(`Your saved settings are not valid, so the run cannot tell which AI tools you allow: ${file}`);
  }
  return { platforms, gitPrivacy, saved: true };
}
