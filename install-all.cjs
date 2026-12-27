const install = require('./install-codex.cjs');
const path = require('node:path');
const home = require('node:os').homedir();
for (const directory of ['.agents/skills', '.claude/skills', '.gemini/config/skills']) {
  install(path.join(home, directory));
}
