// Server-side signing secret. Taken from TOKEN_SECRET if set; otherwise generated once on first start and
// kept on the data volume (file mode 600), so it never has to be typed, copied or shown anywhere.
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const DIR = process.env.DATA_DIR || './.data';
const FILE = join(DIR, '.secrets.json');

function load() {
  try { return JSON.parse(readFileSync(FILE, 'utf8')); } catch { return {}; }
}
function ensure(name) {
  if (process.env[name]) return process.env[name];
  const s = load();
  if (!s[name]) {
    s[name] = randomBytes(32).toString('base64url');
    mkdirSync(DIR, { recursive: true });
    writeFileSync(FILE, JSON.stringify(s), { mode: 0o600 });
  }
  return s[name];
}

export const TOKEN_SECRET = ensure('TOKEN_SECRET');
