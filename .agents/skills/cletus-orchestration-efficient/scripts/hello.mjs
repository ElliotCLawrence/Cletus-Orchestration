// Starts a project under either flow: shows the pug, and tells the app which Herdr space the project belongs to.
// node hello.mjs <project folder> <efficient|heavy> [--stay]
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, realpathSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { program } from './usage.mjs';

export const PUG = String.raw`
     .--------.
   /
  |    __,--,__
  |   /_ o  o _\
  |   \|( @@ )|/
  |     \_UU_/
   \
     '--------'
`.slice(1);

const listFile = () => join(homedir(), '.cache', 'herdr-orchestration', 'cletus-projects.json');
export function started() {
  try { const list = JSON.parse(readFileSync(listFile(), 'utf8')); return Array.isArray(list) ? list.filter((p) => typeof p?.folder === 'string') : []; } catch { return []; }
}
function save(list) {
  mkdirSync(dirname(listFile()), { recursive: true });
  const temp = `${listFile()}.${process.pid}.tmp`;
  writeFileSync(temp, JSON.stringify(list.slice(0, 50), null, 2) + '\n');
  renameSync(temp, listFile());
}

// The Herdr space this terminal is shown in, or null outside Herdr. Only asks about this terminal, and changes nothing.
export function currentSpace() {
  const id = process.env.HC_TERMINAL_ID ?? '';
  if (!/^t[a-z0-9]+$/.test(id)) return null;
  try {
    const r = spawnSync(program('hc'), ['get', id, '--json'], { encoding: 'utf8', timeout: 4000, windowsHide: true, cwd: homedir() });
    const got = JSON.parse(r.stdout), { labels } = got.terminal ?? got;
    const name = labels?.where?.split(' / ')[0];
    return labels?.['herdr.space'] && name ? { id: labels['herdr.space'], name } : null;
  } catch { return null; }
}

const same = (a, b) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b);
// Adds the project, or updates it. A run resumed from the app has no space of its own, so the earlier one stays.
export function record(list, { folder, flow, space, at }) {
  const old = list.find((p) => same(p.folder, folder));
  return [{ folder, flow, space: space ?? old?.space ?? null, at: old?.at ?? at }, ...list.filter((p) => p !== old)];
}
export function register(folder, flow, space = currentSpace()) {
  save(record(started(), { folder: realpathSync.native(folder), flow, space, at: new Date().toISOString() }));
}
// Worth one question: this space is named after something else, and the project has not been started from it before.
export const isSeparate = (list, folder, space) => Boolean(space) && space.name.toLowerCase() !== basename(folder).toLowerCase()
  && !list.some((p) => same(p.folder, folder) && p.space?.id === space.id);

const question = (folder, space) => `Not started yet. Ask the user this once, in your own words, and wait for the answer:

  "${basename(folder)}" looks separate from this Herdr space, "${space.name}". Start it in its own space, or keep it here?

Keep it here: run this command again with --stay.

Own space: a running agent cannot be moved, so a new one takes over.
1. Write a short brief: the goal, the folder, what was decided, what is open, and which flow to use.
2. Run herdr-app do space.new once, with --name "${basename(folder)}", --folder "${folder}", --argv with this client (such as '["claude"]')
   and --task with the brief. If the result is unclear, look with herdr-app ls. Do not run it twice.
3. Tell the user where it is, and stop working on that project here, so that it has one lead.
`;

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [given, flow, stay, ...rest] = process.argv.slice(2);
  try {
    if (!given || !isAbsolute(given) || !['efficient', 'heavy'].includes(flow) || ![undefined, '--stay'].includes(stay) || rest.length) throw Error('Usage: node hello.mjs <absolute project folder> <efficient|heavy> [--stay]');
    if (!statSync(given).isDirectory()) throw Error('The project folder must exist first.');
    const folder = realpathSync.native(given), space = currentSpace();
    if (!stay && isSeparate(started(), folder, space)) console.log(question(folder, space));
    else {
      register(folder, flow, space);
      console.log(`${PUG}  Cletus is on it: ${basename(folder)} (${flow === 'heavy' ? 'Heavy' : 'Efficient'})`);
    }
  } catch (e) { console.error(e.code === 'ENOENT' ? 'The project folder must exist first.' : e.message); process.exitCode = 2; }
}
