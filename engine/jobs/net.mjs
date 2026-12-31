// Network and file helpers for the GitHub jobs (Node 20+, no packages).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
export const sleep = (ms) => new Promise(r => setTimeout(r, ms));
export async function getJson(url, { tries = 4, timeout = 25000, optional = false } = {}) {
  let last = '';
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(timeout), headers: { accept: 'application/json', 'user-agent': 'ironclad-quant' } });
      if (r.ok) return await r.json();
      last = String(r.status); if (r.status === 404 || r.status === 400) break;
      if (r.status === 429) await sleep(2500 * (i + 1));
    } catch (e) { last = e.message; }
    await sleep(800 * (i + 1));
  }
  if (optional) return null;
  throw new Error(`${last} ${url}`);
}
export async function pool(list, n, fn) { const q = [...list.entries()], out = new Array(list.length); await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (q.length) { const [i, v] = q.shift(); out[i] = await fn(v, i); } })); return out; }
export const readJson = (f, dflt = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return dflt; } };
export const writeJson = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); const s = JSON.stringify(v); fs.writeFileSync(f, s); return s.length; };
export const listDays = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /^\d{8}\.json$/.test(f)).map(f => f.slice(0, 8)).sort() : []);
// The version on main right now, when it isn't the one this job started with. A job runs for hours on the code it started with; when a new
// version of the site is out it stops, and the run waiting behind it carries on with the new code, so the page and the saved picks always follow
// the same rules. Asked from git itself: a copy from the web can be minutes old.
export function otherVersion(root, { branch = 'main' } = {}) {
  const git = (...a) => execFileSync('git', a, { cwd: root, timeout: 60000, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
  try { const mine = readJson(path.join(root, 'app.json'))?.v; if (!mine) return null; git('fetch', '-q', '--depth', '1', 'origin', branch); const theirs = JSON.parse(git('show', 'FETCH_HEAD:./app.json')).v; return theirs && theirs !== mine ? theirs : null; } catch { return null; }
}
export async function getText(url, { tries = 3, timeout = 90000, optional = false } = {}) { let last = ''; for (let i = 0; i < tries; i++) { try { const r = await fetch(url, { signal: AbortSignal.timeout(timeout), headers: { 'user-agent': 'ironclad-quant (private use)' } }); if (r.ok) return await r.text(); last = String(r.status); if (r.status === 404) break; } catch (e) { last = e.message; } await sleep(1500 * (i + 1)); } if (optional) return null; throw new Error(`${last} ${url}`); }
