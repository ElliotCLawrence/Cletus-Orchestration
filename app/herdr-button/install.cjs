// Adds the Cletus Orchestration button to the sidebar of the Herdr desktop app.
// Usage: node install.cjs [--layout <name>] [--home <herdr-app folder>]
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const FILES = ['main.js', 'mod.json', 'pug.svg'];
const BLOCK = { id: 'cletus', type: 'block', size: { px: 36 }, content: { mod: 'cletus' } };

const json = (file) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return {}; } };
const parentOf = (node, wanted) => (node.children?.some(wanted) ? node : node.children?.map((c) => parentOf(c, wanted)).find(Boolean));

// Checks everything first, so a problem leaves Herdr as it was.
function install(home, chosen) {
  if (!fs.existsSync(path.join(home, 'layouts'))) throw Error(`The Herdr desktop app was not found in ${home}. Install it from https://herdr.dev/ and open it once.`);
  const mod = path.join(home, 'mods', 'cletus');
  const isNew = !fs.existsSync(mod);
  // The folder must have this name, because the icon and the palette command use it.
  if (!isNew && !(fs.existsSync(path.join(mod, 'main.js')) && fs.readFileSync(path.join(mod, 'main.js'), 'utf8').includes('Cletus Orchestration'))) throw Error(`Another mod already uses the name "cletus": ${mod}`);

  const layoutFile = (name) => path.join(home, 'layouts', `${name}.json`);
  const shown = json(path.join(home, 'shared.json')).layout ?? 'main';
  const from = chosen ?? shown;
  if (!/^[\w.-]+$/.test(from) || !fs.readdirSync(path.join(home, 'layouts')).includes(`${from}.json`)) throw Error(`There is no layout called "${from}".`);
  // Updates put Herdr's own layouts back, so those are copied instead of changed.
  // Without Herdr's own list there is no way to tell, and a copy is always safe.
  const list = json(path.join(home, 'installed.json'));
  const shipped = from === 'main' || Object.hasOwn(list, `layout:${from}`) || (!Object.hasOwn(list, 'layout:main') && !/^cletus(-|$)/.test(from));
  const name = !shipped ? from : from === 'main' ? 'cletus' : `cletus-${from}`;
  const file = layoutFile(name);
  const exists = fs.existsSync(file);
  const root = JSON.parse(fs.readFileSync(exists ? file : layoutFile(from), 'utf8'));
  const has = Boolean(parentOf(root, (c) => c.content?.mod === 'cletus'));
  if (!has) {
    const parent = parentOf(root, (c) => c.id === 'sidebar-footer');
    if (!parent) throw Error(`The layout "${name}" has no "sidebar-footer", so there is no known place for the button. Choose another with --layout, or ask an agent to add this block where you want it: ${JSON.stringify(BLOCK)}`);
    parent.children.splice(parent.children.findIndex((c) => c.id === 'sidebar-footer'), 0, BLOCK);
  }

  // Herdr gives a folder without a mod.json a wide panel of its own, so a new mod arrives complete, in one move.
  const to = isNew ? path.join(home, '.installing-cletus') : mod;
  if (isNew) fs.rmSync(to, { recursive: true, force: true });
  fs.mkdirSync(path.join(home, 'mods'), { recursive: true });
  fs.mkdirSync(to, { recursive: true });
  for (const f of FILES) {
    const next = fs.readFileSync(path.join(__dirname, f)), at = path.join(to, f);
    if (!fs.existsSync(at) || !fs.readFileSync(at).equals(next)) fs.writeFileSync(at, next);
  }
  if (isNew) fs.renameSync(to, mod);

  let backup;
  if (!has) {
    if (exists && !fs.existsSync(`${file}.before-cletus`)) fs.copyFileSync(file, backup = `${file}.before-cletus`);
    fs.writeFileSync(`${file}.new`, JSON.stringify(root, null, 2) + '\n');
    fs.renameSync(`${file}.new`, file);
  }
  return { layout: name, added: !has, backup, switchTo: name !== shown };
}
module.exports = { install };

if (require.main === module) {
  const args = process.argv.slice(2), options = {};
  while (args.length) {
    const [flag, value] = args.splice(0, 2);
    if (!['--layout', '--home'].includes(flag) || !value) { console.error('Usage: node install.cjs [--layout <name>] [--home <herdr-app folder>]'); process.exit(2); }
    options[flag.slice(2)] = value;
  }
  try {
    const r = install(options.home ?? process.env.HERDR_APP_HOME ?? path.join(os.homedir(), '.config', 'herdr-app'), options.layout);
    console.log(r.added ? `Added the Cletus Orchestration button to your "${r.layout}" layout in Herdr.` : `The button is already in your "${r.layout}" layout. Its files are up to date.`);
    if (r.backup) console.log(`Your layout as it was: ${r.backup}`);
    if (r.switchTo) console.log(`To see it, switch to that layout: herdr-app do layout.switch --name ${r.layout}`);
    console.log('Open the Cletus Orchestration app once, so that the button can find it.');
  } catch (e) { console.error(`${e.message}\nNothing was changed.`); process.exitCode = 1; }
}
