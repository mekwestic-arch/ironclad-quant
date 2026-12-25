// Novig's play-money exchange: signing, order sizes and keeping score. Pure functions; the page does the sending.
// Only the paper address is written down anywhere in this site, and a paper key doesn't work on the real exchange.
export const PAPER = 'https://api.paper.novig.com';
const te = new TextEncoder(), hex = (b) => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''), b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b)));

const enc = (s) => [...te.encode(s)].map(b => (/[A-Za-z0-9\-._~+]/.test(String.fromCharCode(b)) ? String.fromCharCode(b) : `%${b.toString(16).toUpperCase().padStart(2, '0')}`)).join('');
export function canonicalQuery(q) { if (!q) return ''; return q.split('&').map(x => { const i = x.indexOf('='); return (i < 0 ? [x, ''] : [x.slice(0, i), x.slice(i + 1)]).map(v => enc(decodeURIComponent(v))); }).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0)).map(x => x.join('=')).join('&'); }
export async function stringToSign({ ts, method, path, query = '', body = '' }) { return ['NOVIG-V3', String(ts), method.toUpperCase(), path, canonicalQuery(query), hex(await crypto.subtle.digest('SHA-256', te.encode(body)))].join('\n'); }
// Browsers give P-256 signatures as r and s side by side; Novig wants them wrapped (DER).
export function toDer(raw) { const u = new Uint8Array(raw), int = (a) => { let i = 0; while (i < a.length - 1 && a[i] === 0) i++; a = a.slice(i); return a[0] & 128 ? [0, ...a] : [...a]; }, r = int(u.slice(0, 32)), s = int(u.slice(32)); return new Uint8Array([48, r.length + s.length + 4, 2, r.length, ...r, 2, s.length, ...s]); }
const ALG = { Ed25519: { name: 'Ed25519' }, 'P-256': { name: 'ECDSA', namedCurve: 'P-256' } };
export async function sign(key, alg, text) { const d = te.encode(text); return b64(alg === 'Ed25519' ? await crypto.subtle.sign('Ed25519', key, d) : toDer(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, d))); }
// A .pem file -> a key the browser can use but never show again.
export async function readPem(text) {
  const m = String(text || '').match(/-----BEGIN PRIVATE KEY-----([\s\S]+?)-----END PRIVATE KEY-----/); if (!m) return null; let der; try { der = Uint8Array.from(atob(m[1].replace(/\s/g, '')), c => c.charCodeAt(0)); } catch { return null; }
  for (const alg of Object.keys(ALG)) { try { return { alg, key: await crypto.subtle.importKey('pkcs8', der, ALG[alg], false, ['sign']) }; } catch { /* the other kind */ } } return null;
}
export async function newKey() {
  for (const alg of Object.keys(ALG)) { try { const k = await crypto.subtle.generateKey(ALG[alg], false, ['sign', 'verify']), spki = b64(await crypto.subtle.exportKey('spki', k.publicKey)); return { alg, key: k.privateKey, pem: `-----BEGIN PUBLIC KEY-----\n${spki.match(/.{1,64}/g).join('\n')}\n-----END PUBLIC KEY-----\n` }; } catch { /* older browser */ } } return null;
}

// ---------------------------------------------------------------- sizes. A contract pays 1 cent if it wins and costs price x 1 cent, plus the fee.
export const feeOf = (cents, c) => 100 * c * (cents / 100) * (1 - cents / 100);
export const contractsFor = (dollars, costCents) => (costCents > 0 ? Math.floor(dollars * 1e4 / costCents + 1e-6) : 0);
export const priceText = (cents) => (cents / 100).toFixed(3);
// What Novig says was filled, all pieces of one order together. -> { qty, paid } with paid in dollars, fees included.
export function filled(fills, bet) { const f = (fills || []).filter(x => (bet.orderId && x.orderId === bet.orderId) || (x.clientId && x.clientId === bet.id)); return f.length ? { qty: f.reduce((a, x) => a + x.qty, 0), paid: +f.reduce((a, x) => a + +x.cost + +(x.fee || 0), 0).toFixed(5) } : null; }

// ---------------------------------------------------------------- keeping score
export const won = (b) => (b.hit ? b.qty / 100 : 0) - b.paid;
export function score(bets) { const g = bets.filter(b => b.state === 'filled' && b.hit != null), paid = g.reduce((a, b) => a + b.paid, 0), qty = g.reduce((a, b) => a + b.qty, 0), real = bets.filter(b => b.state === 'filled' && b.real); return { n: g.length, hits: g.filter(b => b.hit).length, need: qty ? paid / (qty / 100) : null, money: g.reduce((a, b) => a + won(b), 0), paid, open: bets.filter(b => b.state === 'filled' && b.hit == null && !b.void).length, gap: real.length ? real.reduce((a, b) => a + 1e4 * b.paid / b.qty - b.real, 0) / real.length : null }; }
