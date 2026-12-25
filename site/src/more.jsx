import { useRef, useState } from 'preact/hooks';
import { isPre, minutesOld, refresh } from './data.js';
import { S, VERSION, openSheet, toast, view } from './store.js';
import { backupFile, restore, setting } from './user.js';
import { Btn, Empty, Icon, Section, Seg } from './ui.jsx';
import { Top } from './today.jsx';
import { ask } from './ask.js';
import { WORDS } from './words.js';
import { ago, plural } from './fmt.js';

const TRY = ['Who is underrated today?', 'Best returners on clay', 'Easiest women to beat on hard courts', 'Sinner against Alcaraz', 'How did the site do lately?'];
function Ask() {
  const v = S.view, go = async (text) => { const q = text.trim(); if (!q) return; const a = await ask(q); view({ ask: '', askLog: [{ q, a }, ...S.view.askLog].slice(0, 6) }); };
  return <Section title="Ask"><form class="check" onSubmit={(e) => { e.preventDefault(); go(v.ask); }}><input class="grow" value={v.ask} onInput={(e) => view({ ask: e.currentTarget.value })} placeholder="A player, two players, or a question" aria-label="Your question" enterkeyhint="search" /><Btn kind="fill">Ask</Btn></form>
    {v.askLog.length === 0 ? <div class="chips wrap">{TRY.map(t => <button class="chip" key={t} onClick={() => go(t)}>{t}</button>)}</div> : <ul class="answers" aria-live="polite">{v.askLog.map((x, i) => <li key={v.askLog.length - i}><strong>{x.q}</strong><p>{x.a.t}</p>{x.a.links?.length > 0 && <div class="chips wrap">{x.a.links.map(l => <button class="chip" key={l.k + l.id} onClick={() => openSheet(l.k, l.id)}>{l.t}</button>)}</div>}</li>)}</ul>}</Section>;
}
const LOOKS = [['apple', 'Standard'], ['court', 'Center court'], ['terminal', 'Terminal'], ['night', 'Starry night']];
function Data() {
  const b = S.base, l = S.live, pre = (S.slate?.matches || []).filter(isPre), k = pre.map(m => m.qAt).filter(Boolean).sort().at(-1), rows = [['Players and results', b ? `${ago(minutesOld(b.at))}` : 'not loaded', minutesOld(b?.at) < 2200], ['Schedule and scores', l ? ago(minutesOld(l.at)) + (l.self ? ', read directly' : '') : 'not loaded', minutesOld(l?.at) < 400], ['Prices from Kalshi', k ? ago(minutesOld(k)) : pre.length ? 'none open' : 'no matches to price', !k || minutesOld(k) < 240]];
  return <Section title="Is everything up to date?"><ul class="status">{rows.map(([t, x, ok]) => <li key={t}><Icon n={ok ? 'check' : 'warn'} size={17} w={2.2} class={ok ? 'soft' : 'amber'} /><span>{t}</span><span class="note">{x}</span></li>)}</ul><Btn onClick={() => refresh(true)} disabled={S.busy}>{S.busy ? 'Updating' : 'Update now'}</Btn></Section>;
}
function Backup() {
  const file = useRef(null), u = S.user, n = (u?.slips.length || 0) + (u?.reads.length || 0) + (u?.checks.length || 0);
  const out = async () => { const f = backupFile(); try { if (navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f], title: 'Ironclad Tennis backup' }); return; } } catch (e) { if (e.name === 'AbortError') return; } const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  const read = async (e) => { const el = e.currentTarget, f = el.files?.[0]; if (!f) return; const err = restore(await f.text()); toast(err || 'Added to what was here.'); el.value = ''; };
  return <Section title="Your phone and your PC" note={`Slips, reads and price checks stay on the device you made them on (${plural(n, 'item')} here). To move them, save a backup and open it on the other one.`}><div class="btns"><Btn onClick={out}>Save a backup</Btn><Btn onClick={() => file.current.click()}>Open a backup</Btn><input ref={file} type="file" accept="application/json,.json" hidden onChange={read} /></div></Section>;
}
export function More() {
  const s = S.user?.set || {};
  return <><Top title="More" /><Ask /><Data /><Section title="Look"><Seg items={[['auto', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']]} value={s.mode} onPick={(mode) => setting({ mode })} label="Light or dark" small /><Seg items={LOOKS} value={s.look} onPick={(look) => setting({ look })} label="Theme" small fit /></Section><Backup />
    <Section title="What the words mean"><dl class="words">{WORDS.map(([t, x]) => <div key={t}><dt>{t}</dt><dd>{x}</dd></div>)}</dl></Section>
    <Section title="Other sites"><div class="links"><a href="../">NBA edition <Icon n="chev" size={16} /></a><a href="../nfl/">NFL edition <Icon n="chev" size={16} /></a></div><p class="note">Ironclad Quant Tennis {VERSION}. For private use. Results: <a href="https://www.valuebetennis.com/donnees.htm" rel="noopener">Valuebetennis, Résultats et cotes de tennis depuis 2021</a> (<a href="https://creativecommons.org/licenses/by/4.0/" rel="noopener">CC BY 4.0</a>, reworked here). Serve and return averages made from TennisMyLife's data, schedule and scores from ESPN, prices from Kalshi, weather from Open-Meteo, flags from flag-icons (MIT).</p></Section></>;
}
void Empty; void useState;
