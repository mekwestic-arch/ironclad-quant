import { Component, render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { S, TABS, bootRoute, go, useStore, set } from './store.js';
import { applyLook, flush, loadUser, save } from './user.js';
import { boot, lookNow, pollScores, rebuild, refresh, settle, update } from './data.js';
import { Icon, Toast } from './ui.jsx';
import { Tonight, pickLists } from './tonight.jsx';
import { Players } from './players.jsx';
import { Defense, TeamSheet } from './defense.jsx';
import { Draft, SlipBar, SlipSheet, Slips, longNow, readyNow } from './slips.jsx';
import { Record } from './record.jsx';
import { More } from './more.jsx';
import { Ideas } from './ideas.jsx';
import { PlayerSheet } from './player.jsx';
import { ask } from './ask.js';

const NAMES = { tonight: 'Tonight', players: 'Players', defense: 'Defense', slips: 'Slips', record: 'Record', more: 'More', ideas: 'Idea Lab' }, VIEWS = { tonight: Tonight, players: Players, defense: Defense, slips: Slips, record: Record, more: More, ideas: Ideas };
// One broken page must never leave a blank screen.
class Guard extends Component { constructor() { super(); this.state = { err: null }; } static getDerivedStateFromError(err) { return { err }; } componentDidCatch(e) { console.error(e); window.__icErrors = [...(window.__icErrors || []), String(e?.stack || e)]; } componentDidUpdate(p) { if (p.k !== this.props.k && this.state.err) this.setState({ err: null }); } render() { return this.state.err ? <div class="empty"><strong>This page hit a problem</strong><p>The rest of the site still works. <button class="btn" onClick={() => location.reload()}>Reload</button> <a href="./classic/">Open the classic site</a></p></div> : this.props.children; } }
function Nav() { const n = S.user?.draft?.length || 0; const here = S.tab === 'ideas' ? 'record' : S.tab; return <nav class="tabs" aria-label="Main">{<span class="brand">Ironclad Quant</span>}{TABS.map(t => <button key={t} class={here === t ? 'on' : ''} aria-current={here === t ? 'page' : undefined} onClick={() => go(t)}><Icon n={t} size={25} /><span>{NAMES[t]}</span>{t === 'slips' && n > 0 && <b class="badge" aria-label={`${n} on your slip`}>{n}</b>}</button>)}</nav>; }
const WIDE = matchMedia('(min-width: 1360px)');
function useWide() { const [w, setW] = useState(WIDE.matches); useEffect(() => { const f = () => setW(WIDE.matches); WIDE.addEventListener('change', f); return () => WIDE.removeEventListener('change', f); }, []); return w; }
function App() {
  useStore(); const wide = useWide(), V = VIEWS[S.tab], sh = S.sheet; useEffect(() => { document.title = `${NAMES[S.tab]} | Ironclad Quant`; }, [S.tab]); useEffect(lookNow, [S.tab, S.view.game, sh?.id]);
  useEffect(() => { document.querySelectorAll('a[data-rel]').forEach(a => { a.href = /\/(next)\//.test(location.pathname) ? `../${a.dataset.rel}` : `./${a.dataset.rel}`; }); });
  return <><a class="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Skip to content</a><Nav /><main id="main" tabindex="-1"><Guard k={S.tab}><V /></Guard></main>
    {wide ? <aside class="side" aria-label="Your slip"><h2>Your slip</h2><Guard k="side"><Draft /></Guard></aside> : <SlipBar />}
    {sh && <Guard k={`${sh.k}${sh.id}`}>{sh.k === 'p' ? <PlayerSheet key={sh.id} id={sh.id} /> : sh.k === 't' ? <TeamSheet key={sh.id} id={sh.id} /> : <SlipSheet />}</Guard>}<Toast />
    {S.newVersion && <button class="update" onClick={update}>A new version is ready. Tap to update.</button>}</>;
}
bootRoute(); S.user = null; const root = document.getElementById('app'); root.textContent = ''; render(<App />, root);
loadUser().then(() => { applyLook(); settle(); }); matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyLook); window.addEventListener('pagehide', flush); boot();
window.__ic = { S, save, set, refresh, rebuild, settle, pollScores, pickLists, readyNow, longNow, ask };
