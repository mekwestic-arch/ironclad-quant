// Talks to Novig straight from this browser: today's public prices (no key), and the play-money exchange (your paper key).
// The key is kept in this browser as something it can sign with but never show. It is never saved with your backup or sent anywhere.
import { NOVIG_STAT, NOVIG_URL, novigByGame, parseNovig } from '../../engine/core/novig.mjs';
import { PAPER, contractsFor, feeOf, filled, newKey, priceText, readPem, sign, stringToSign } from '../../engine/core/paper.mjs';
import { nameKey } from '../../engine/core/util.mjs';
import { S, ping, set } from './store.js';
import { idbGet, idbPut, save, uid } from './user.js';
const MIN = 60e3, sleep = (ms) => new Promise(r => setTimeout(r, ms));

// ---------------------------------------------------------------- real prices, read right now
const MINE = Object.keys(NOVIG_STAT);                        // the same kinds the job reads, or a refresh would empty the threes
async function list(host, q) { const all = []; let cur = ''; for (let p = 0; p < 6; p++) { const r = await fetch(`${host}?league=NBA&eventStatus=OPEN_PREGAME&${q}&limit=5000${cur ? `&after=${encodeURIComponent(cur)}` : ''}`, { signal: AbortSignal.timeout?.(25000) }); if (!r.ok) throw new Error(`Novig ${r.status}`); const j = await r.json(); all.push(...(j.items || [])); cur = j.next; if (!cur) break; } return all; }
let reading = false, readAt = 0;
export async function readNovig(force = false) {
  const now = Date.now(), soon = (S.live?.games || []).filter(g => Date.parse(g.start) > now), jobAt = Math.max(0, ...soon.map(g => Date.parse(g.novAt) || 0)); if (reading || !S.base || !soon.length || (!force && (now - readAt < 10 * MIN || now - jobAt < 10 * MIN)) || now - readAt < 20e3) return false;
  reading = true; readAt = now; try { const by = novigByGame(await list(NOVIG_URL, `marketType=${MINE.join(',')}&startsBefore=${now + 40 * 60 * MIN}`), S.base, soon); if (Object.keys(by).length) { S.novig = { at: new Date(now).toISOString(), by }; return true; } } catch { /* the job's prices still show */ } finally { reading = false; } return false;
}

// ---------------------------------------------------------------- signed calls
class NovigError extends Error { constructor(status, code, message) { super(message || code || `Novig answered ${status}`); this.status = status; this.code = code; } }
// Novig refuses a request stamped more than 30 seconds off its own clock, and a PC can be that far off while looking right. So the
// site keeps its own correction: first from the time its own web server gives, then by narrowing in on what Novig says (too old, too far ahead).
let shift = 0;
async function siteClock() { try { const a = Date.now(), r = await fetch(`./app.json?clock=${a}`, { cache: 'no-store' }), d = Date.parse(r.headers.get('date')); return Number.isFinite(d) ? Math.round(d + 500 - (a + Date.now()) / 2) : null; } catch { return null; } }
async function call(k, method, path, { query = '', body = null } = {}) {
  const text = body ? JSON.stringify(body) : ''; let lo = null, hi = null, asked = false;
  for (let n = 0; ; n++) {
    const off = shift, ts = Date.now() + off, sig = await sign(k.key, k.alg, await stringToSign({ ts, method, path, query, body: text })); let r;
    try { r = await fetch(`${PAPER}${path}${query ? `?${query}` : ''}`, { method, headers: { 'Content-Type': 'application/json', 'Novig-Key-Id': k.id, 'Novig-Timestamp': String(ts), 'Novig-Signature': sig }, body: text || undefined, signal: AbortSignal.timeout?.(20000) }); } catch { throw new NovigError(0, 'NO_ANSWER', "Novig didn't answer. Check your connection."); }
    const j = await r.json().catch(() => null); if (r.ok) return j; const late = /timestamp is too far/i.test(j?.message), early = /timestamp is too old/i.test(j?.message);
    if (r.status !== 401 || !(late || early) || n >= 24) throw new NovigError(r.status, j?.code, j?.message);      // only a clock refusal is sent again: Novig did nothing with it
    if (late) hi = hi == null ? off : Math.min(hi, off); else lo = lo == null ? off : Math.max(lo, off);
    let next = null; if (!asked) { asked = true; next = await siteClock(); } if (next == null || (hi != null && next >= hi) || (lo != null && next <= lo)) next = lo != null && hi != null ? Math.round((lo + hi) / 2) : late ? off - 45e3 * 2 ** n : off + 45e3 * 2 ** n; shift = next;
  }
}
const plain = (e) => (e.code === 'NO_ANSWER' ? e.message : /api key not found/i.test(e.message) ? "Novig's paper site doesn't know this key. Make it on paper.novig.com, not novig.com, and check the key ID." : /signature verification failed/i.test(e.message) ? "That key file doesn't belong to this key ID. If you made more than one key, use the file and ID from the same one." : /has expired/i.test(e.message) ? 'That key has expired. Make a new one on paper.novig.com.' : e.code === 'INSUFFICIENT_BALANCE' ? 'Not enough practice money left in here. Add more first.' : e.code === 'MARKET_CLOSED' ? 'Novig has closed this one.' : e.code === 'RATE_LIMIT_EXCEEDED' ? 'Too many requests at once. Wait a minute.' : e.status === 403 ? "This key isn't allowed to do that. Use the management key from your profile." : `Novig said no: ${e.message}`);

const KEY = 'novig-paper'; export const START = 1000;
export async function loadPaper() { const k = await idbGet(KEY); set({ paper: k?.main ? { ...k, ready: true } : { ready: true } }); if (k?.main) { refreshPaper(); } }
const device = () => (/iPhone|iPad/.test(navigator.userAgent) ? 'iPhone' : /Android/.test(navigator.userAgent) ? 'Android' : 'computer');
const store = async (p) => { set({ paper: { ...S.paper, ...p } }); const { main, wallet } = S.paper; return idbPut(KEY, { main, wallet }); };
export async function connect(pem, id) {
  const uuid = String(id).trim().toLowerCase(); if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(uuid)) return 'The key ID looks like 01a2acd8-8c71-7191-b93e-ac3605268ae3. Copy it from the same screen as the key.';
  const k = await readPem(pem); if (!k) return "That isn't the key file. It's called novig-api-key and ends in .pem."; const main = { ...k, id: uuid };
  try { await call(main, 'GET', '/v3/account/subaccounts'); if (!S.paper?.wallet) { const t = await newKey(); if (!t) return 'This browser is too old to make a safe key. Update it and try again.'; const r = await call(main, 'POST', '/v3/account/subaccounts', { body: { label: `Ironclad ${device()}`, publicKey: t.pem, algorithm: t.alg } }); if (!await store({ main, wallet: { alg: t.alg, key: t.key, id: r.keyId } })) return 'This browser is blocking storage, so the key could not be kept.'; } else await store({ main }); } catch (e) { return plain(e); }
  const err = await addMoney(START); await refreshPaper(); return err;
}
export async function addMoney(dollars) {
  const { main, wallet } = S.paper, path = `/v3/account/subaccounts/${wallet.id}/transfer`; try { let t = await call(main, 'POST', path, { body: { direction: 'fund', amount: dollars.toFixed(5), clientTransferId: `ironclad-${uid()}` } }); for (let i = 0; i < 8 && t.status === 'Requested'; i++) { await sleep(700); t = await call(main, 'GET', `/v3/account/subaccounts/${wallet.id}/transfers/${t.transferId}`); } if (t.status === 'Rejected') return "Novig didn't move the practice money. Check that your paper account still has some."; await refreshPaper(); return null; } catch (e) { return plain(e); }
}
export async function disconnect() {       // hand the unused play money back first, so it isn't stranded
  const { main, wallet, balance } = S.paper; if (balance > 0) await call(main, 'POST', `/v3/account/subaccounts/${wallet.id}/transfer`, { body: { direction: 'defund', amount: balance.toFixed(5), clientTransferId: `ironclad-${uid()}` } }).catch(() => {});
  await idbPut(KEY, null); set({ paper: { ready: true } }); }

// ---------------------------------------------------------------- balance, and what really got filled
const put = (id, patch) => save({ paper: S.user.paper.map(b => (b.id === id ? { ...b, ...patch } : b)) });
let refreshing = null;
export function refreshPaper() { if (!S.paper?.wallet) return Promise.resolve(); return (refreshing = refreshing || doRefresh().finally(() => { refreshing = null; })); }
async function doRefresh() {
  const w = S.paper.wallet; try {
    const b = await call(w, 'GET', `/v3/account/subaccounts/${w.id}/balance`); set({ paper: { ...S.paper, balance: +b.balance, at: Date.now(), err: null } });
    const wait = (S.user?.paper || []).filter(x => x.state === 'sent' && x.wallet === w.id); if (!wait.length) return; const j = await call(w, 'GET', '/v3/portfolio/fills', { query: 'limit=500' });
    wait.forEach(x => { const f = filled(j.items, x); if (f) put(x.id, { state: 'filled', ...f }); else if (Date.now() - Date.parse(x.at) > 2 * MIN) put(x.id, { state: 'missed' }); });
  } catch (e) { set({ paper: { ...S.paper, err: plain(e) } }); }
}

// ---------------------------------------------------------------- one practice bet: take the best price on the board now, or nothing
export const betOn = (l) => (S.user?.paper || []).find(b => b.gid === l.gid && b.pid === l.pid && b.s === l.s && b.state !== 'missed');
const TYPE = Object.fromEntries(Object.entries(NOVIG_STAT).map(([a, b]) => [b, a])), busy = new Set();
export async function practice(l, { stake, why, real = null }) {
  const w = S.paper?.wallet, t0 = Date.parse(l.start), lock = `${l.gid}|${l.pid}|${l.s}`; if (!w) return { err: 'Connect your paper account first.' }; if (t0 <= Date.now()) return { err: 'That game has already started.' }; if (busy.has(lock) || betOn(l)) return { err: `You already have a practice bet on ${l.n} here.` };
  busy.add(lock); try {
    const m = (await list(`${PAPER}/v3/public/catalog/markets`, `marketType=${TYPE[l.s]}&startsAfter=${t0 - 3 * 60 * MIN}&startsBefore=${t0 + 3 * 60 * MIN}`)).map(parseNovig).filter(x => x && x.k === l.k && nameKey(x.name) === nameKey(l.n)).sort((a, b) => a.ask - b.ask)[0]; if (!m) return { err: `Nobody is selling ${l.n} at this number on the paper exchange.` };
    const cost = m.ask + feeOf(m.ask, m.rate), qty = contractsFor(stake, cost), id = crypto.randomUUID ? crypto.randomUUID() : null; if (!id || qty < 1) return { err: 'That amount is too small.' };
    save({ paper: [{ id, at: new Date().toISOString(), wallet: w.id, gid: l.gid, pid: l.pid, n: l.n, t: l.t, o: l.o, s: l.s, k: l.k, p: l.p, start: l.start, day: l.day, why, ask: m.ask, real, want: qty, state: 'sent', qty: 0, paid: 0, hit: null, v: null }, ...S.user.paper] });
    let r; try { r = await call(w, 'POST', '/v3/orders', { body: { outcomeId: m.outcomeId, price: priceText(m.ask), qty, tif: 'IOC', clientId: id } }); }
    catch (e) { if (e.status >= 400 && e.status < 500) { put(id, { state: 'missed' }); return { err: plain(e) }; } if (e.status === 503) { put(id, { state: 'missed' }); return { err: 'The paper exchange is closed right now. Nothing was bet.' }; } return { err: "Novig didn't confirm it. The site will check whether it went through, so don't send it again." }; }   // never sent twice
    put(id, { orderId: r.orderId }); const bet = () => S.user.paper.find(b => b.id === id);
    for (let i = 0; i < 6; i++) { await sleep(i ? 700 : 350); const f = await call(w, 'GET', '/v3/portfolio/fills', { query: `order=${r.orderId}` }).then(j => filled(j.items, bet())).catch(() => null); if (f) { put(id, { state: 'filled', ...f }); if (f.qty >= qty) break; } } refreshPaper(); return { bet: bet() };
  } catch (e) { return { err: e instanceof NovigError ? plain(e) : "The paper exchange didn't answer. Nothing was bet." }; } finally { busy.delete(lock); ping(); }
}
