"""Synthetic ESPN NFL API for headless tests (the shapes the app's parsers read).
A deterministic 2026 season: 32 teams, 16 games a week, weeks 1..FINAL_THRU final with full box scores,
the next week scheduled. Usage: from nfl_mock import Mock; m = Mock(); m.respond(url) -> (status, json)."""
import json, math, os, random, re
from datetime import datetime, timedelta, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = open(os.path.join(HERE, '..', 'src', '10_app.js'), encoding='utf-8').read()
TEAMS = [(m.group(1), int(m.group(2)), m.group(3), m.group(4)) for m in re.finditer(r"\['([A-Z]{2,3})', (\d+), '([^']+)', '([^']+)', '(?:AFC|NFC)'", SRC)]
assert len(TEAMS) == 32, len(TEAMS)
DOMES = {'ARI', 'ATL', 'DAL', 'DET', 'HOU', 'IND', 'LV', 'LAR', 'LAC', 'MIN', 'NO'}
SEASON = 2026
WEEK1_THU = datetime(2026, 9, 10, tzinfo=timezone.utc)
FIRST = ['Jalen', 'Marcus', 'Devin', 'Tyler', 'Chris', 'Andre', 'Josh', 'Kyle', 'Darius', 'Isaiah', 'Trey', 'Malik', 'Cole', 'Brandon', 'Jaylen', 'Derrick', 'Austin', 'Caleb', 'Nico', 'Rashad', 'Owen', 'Zach', 'Elijah', 'Quinn']
LAST = ['Hart', 'Brooks', 'Mason', 'Reed', 'Carter', 'Hayes', 'Price', 'Wells', 'Bennett', 'Foster', 'Graves', 'Holt', 'Lane', 'Monroe', 'Nash', 'Pryor', 'Rivers', 'Sloan', 'Tate', 'Vance', 'Ward', 'York', 'Banks', 'Cobb']
SLOTS = [('QB', 'qb', 0), ('QB', 'qb', 1), ('RB', 'rb', 0), ('RB', 'rb', 1), ('RB', 'rb', 2), ('WR', 'wr1', 0), ('WR', 'wr2', 0), ('WR', 'wr3', 0), ('WR', 'wr1', 1),
         ('TE', 'te', 0), ('TE', 'te', 1), ('K', 'pk', 0)]
TGT_SHARE = {5: .25, 6: .20, 7: .13, 8: .05, 9: .17, 10: .04, 2: .10, 3: .05, 4: .01}
CAR_SHARE = {2: .58, 3: .24, 4: .06, 0: .09, 5: .03}


def wk_date(week, day_offset, hour, minute=0):
    return (WEEK1_THU + timedelta(days=7 * (week - 1) + day_offset)).replace(hour=hour, minute=minute)


class Mock:
    def __init__(self, final_thru=13, cur_week=14, seed=7):
        self.final_thru, self.cur_week = final_thru, cur_week
        self.r = random.Random(seed)
        self.players = {}       # team -> list of dicts
        self.status = {}        # athlete id -> injury status for the current week
        pid = 4000000
        for abbr, tid, name, nick in TEAMS:
            lst = []
            for i, (pos, slot, depth) in enumerate(SLOTS):
                pid += 1
                lst.append({'id': str(pid), 'name': f'{self.r.choice(FIRST)} {self.r.choice(LAST)}', 'pos': pos, 'slot': slot, 'depth': depth, 'i': i,
                            'cr': self.r.uniform(.6, .76), 'ypr': self.r.uniform(8, 14.5), 'ypc': self.r.uniform(3.7, 5.0), 'skill': self.r.uniform(.85, 1.15)})
            self.players[abbr] = lst
        self.team_q = {a: self.r.uniform(.85, 1.15) for a, *_ in TEAMS}       # offense quality
        self.team_d = {a: self.r.uniform(.88, 1.12) for a, *_ in TEAMS}       # defense leakiness (>1 = soft)
        self.weeks = {w: self._schedule(w) for w in range(1, 19)}
        self.boxes = {}
        self.overrides = {}     # event id -> 'post' to finish a scheduled game mid-test
        for w in range(1, final_thru + 1):
            for g in self.weeks[w]:
                self.boxes[g['id']] = self._box(g, w)
        # a few injuries for the current week
        for abbr in ['KC', 'BUF', 'DET', 'PHI', 'SF', 'DAL']:
            p = self.players[abbr][self.r.choice([5, 6, 2])]
            self.status[p['id']] = self.r.choice(['Questionable', 'Out', 'Doubtful'])

    def _schedule(self, w):
        abbrs = [t[0] for t in TEAMS]
        fixed, rot = abbrs[0], abbrs[1:]
        k = (w - 1) % 31
        rot = rot[k:] + rot[:k]
        order = [fixed] + rot
        pairs = [(order[i], order[31 - i]) for i in range(16)]
        games = []
        for gi, (a, b) in enumerate(pairs):
            home, away = (a, b) if (w + gi) % 2 else (b, a)
            if gi == 0: kick = wk_date(w, 1, 0, 15)            # Thursday night (00:15Z Friday)
            elif gi == 15: kick = wk_date(w, 5, 1, 15)         # Monday night
            elif gi == 14: kick = wk_date(w, 4, 1, 20)         # Sunday night
            elif gi >= 11: kick = wk_date(w, 3, 21, 25)
            else: kick = wk_date(w, 3, 18, 0)
            rr = random.Random(w * 100 + gi)
            spread = round((self.team_q[away] - self.team_q[home]) * 14 - 1.5 + rr.uniform(-2, 2)) + 0.5
            total = round(44 + (self.team_q[home] + self.team_q[away] - 2) * 12 + rr.uniform(-3, 3)) + 0.5
            games.append({'id': f'4017{w:02d}{gi:02d}', 'week': w, 'home': home, 'away': away, 'kick': kick, 'spreadHome': spread, 'total': total,
                          'indoor': home in DOMES, 'cond': rr.choice([1, 1, 1, 1, 7, 12, 32]) if home not in DOMES else None, 'temp': rr.randint(28, 70)})
        return games

    def _team_line(self, rr, team, opp, script):
        roster = self.players[team]
        out = [p for p in roster if rr.random() < 0.06 and p['pos'] != 'K']      # random absences
        q, d = self.team_q[team], self.team_d[opp]
        att = max(18, int(rr.gauss(34 - script * 0.35, 5) * (0.9 + 0.1 * q)))
        car = max(12, int(rr.gauss(26 + script * 0.4, 4.5)))
        stats = {}
        def S(p):
            return stats.setdefault(p['id'], {'p': p, 'cmp': 0, 'att': 0, 'pYd': 0, 'pTd': 0, 'int': 0, 'sk': 0, 'car': 0, 'rYd': 0, 'rTd': 0, 'rLg': 0, 'rec': 0, 'reYd': 0, 'reTd': 0, 'reLg': 0, 'tgt': 0, 'fgm': 0, 'fga': 0, 'xpm': 0, 'xpa': 0})
        qb = roster[0] if roster[0] not in out else roster[1]
        # targets
        weights = {i: s * rr.uniform(.7, 1.3) for i, s in TGT_SHARE.items() if roster[i] not in out}
        tw = sum(weights.values())
        tot_cmp = tot_yds = tot_td = 0
        for _ in range(att):
            x = rr.random() * tw
            for i, wgt in weights.items():
                x -= wgt
                if x <= 0: break
            rcv = roster[i]
            s = S(rcv); s['tgt'] += 1
            if rr.random() < rcv['cr'] * (0.97 + 0.06 * (d - 1)):
                y = max(-2, int(rr.gammavariate(2.2, rcv['ypr'] * d * q / 2.2)))
                s['rec'] += 1; s['reYd'] += y; s['reLg'] = max(s['reLg'], y)
                tot_cmp += 1; tot_yds += y
                if rr.random() < 0.055 * d: s['reTd'] += 1; tot_td += 1
        sq = S(qb); sq['att'] = att; sq['cmp'] = tot_cmp; sq['pYd'] = tot_yds; sq['pTd'] = tot_td; sq['int'] = int(rr.random() < .55) + int(rr.random() < .2); sq['sk'] = rr.randint(0, 4)
        # carries
        cw = {i: s * rr.uniform(.8, 1.2) for i, s in CAR_SHARE.items() if roster[i] not in out}
        cwt = sum(cw.values())
        for _ in range(car):
            x = rr.random() * cwt
            for i, wgt in cw.items():
                x -= wgt
                if x <= 0: break
            rb = roster[i]
            s = S(rb); s['car'] += 1
            y = int(rr.gauss(rb['ypc'] * d * q, 5.5))
            s['rYd'] += y; s['rLg'] = max(s['rLg'], y)
            if rr.random() < 0.03 * d: s['rTd'] += 1
        k = roster[11]
        sk = S(k); sk['fga'] = rr.randint(0, 4); sk['fgm'] = sum(rr.random() < .85 for _ in range(sk['fga']))
        tds = sum(s['reTd'] + s['rTd'] for s in stats.values())
        sk['xpa'] = tds; sk['xpm'] = sum(rr.random() < .95 for _ in range(tds))
        score = 6 * tds + sk['xpm'] + 3 * sk['fgm']
        return stats, score

    def _box(self, g, w):
        rr = random.Random(int(g['id']))
        script = -g['spreadHome']
        hs, hscore = self._team_line(rr, g['home'], g['away'], script)
        as_, ascore = self._team_line(rr, g['away'], g['home'], -script)
        if hscore == ascore: hscore += 3
        return {'home': (hs, hscore), 'away': (as_, ascore)}

    # ------------------------------------------------------------------ JSON shapes
    def _state(self, g):
        if g['id'] in self.boxes: return 'post'
        return 'pre'

    def _event(self, g):
        st = self._state(g)
        box = self.boxes.get(g['id'])
        sc = lambda side: str(box[side][1]) if box else '0'
        fav = g['home'] if g['spreadHome'] < 0 else g['away']
        comp = {'id': g['id'], 'date': g['kick'].strftime('%Y-%m-%dT%H:%MZ'),
                'venue': {'fullName': f"{g['home']} Stadium", 'indoor': g['indoor'], 'address': {'city': 'City', 'state': 'ST'}}, 'neutralSite': False,
                'competitors': [{'homeAway': 'home', 'team': {'abbreviation': g['home'], 'id': str(self._tid(g['home']))}, 'score': sc('home'), 'records': [{'type': 'total', 'summary': '7-6'}]},
                                {'homeAway': 'away', 'team': {'abbreviation': g['away'], 'id': str(self._tid(g['away']))}, 'score': sc('away'), 'records': [{'type': 'total', 'summary': '6-7'}]}],
                'odds': [{'details': f"{fav} {-abs(g['spreadHome'])}", 'overUnder': g['total'], 'provider': {'name': 'ESPN BET'}}],
                'broadcasts': [{'names': ['CBS']}],
                'status': {'type': {'state': st, 'completed': st == 'post', 'shortDetail': 'Final' if st == 'post' else 'Sun 1:00 PM'}}}
        ev = {'id': g['id'], 'date': comp['date'], 'season': {'year': SEASON, 'type': 2}, 'week': {'number': g['week']},
              'status': {'type': {'state': st, 'completed': st == 'post', 'shortDetail': comp['status']['type']['shortDetail'], 'detail': ''}}, 'competitions': [comp]}
        if not g['indoor']: ev['weather'] = {'temperature': g['temp'], 'conditionId': str(g['cond']), 'displayValue': 'Rain' if g['cond'] == 12 else 'Clear'}
        return ev

    def _tid(self, abbr): return next(t[1] for t in TEAMS if t[0] == abbr)

    def _calendar(self):
        entries = []
        for w in range(1, 19):
            s = WEEK1_THU + timedelta(days=7 * (w - 1) - 2)
            entries.append({'value': str(w), 'label': f'Week {w}', 'alternateLabel': f'Week {w}', 'detail': '',
                            'startDate': s.strftime('%Y-%m-%dT07:00Z'), 'endDate': (s + timedelta(days=7)).strftime('%Y-%m-%dT06:59Z')})
        post = [{'value': str(i), 'label': l, 'alternateLabel': l, 'detail': '', 'startDate': '2027-01-09T08:00Z', 'endDate': '2027-01-14T07:59Z'}
                for i, l in [(1, 'Wild Card'), (2, 'Divisional Round'), (3, 'Conference Championship'), (4, 'Pro Bowl'), (5, 'Super Bowl')]]
        return [{'value': '1', 'label': 'Preseason', 'startDate': '2026-07-30T07:00Z', 'endDate': '2026-09-02T06:59Z', 'entries': [{'value': '1', 'label': 'Preseason Week 1', 'startDate': '2026-07-30T07:00Z', 'endDate': '2026-08-06T06:59Z'}]},
                {'value': '2', 'label': 'Regular Season', 'startDate': '2026-09-08T07:00Z', 'endDate': '2027-01-07T07:59Z', 'entries': entries},
                {'value': '3', 'label': 'Postseason', 'startDate': '2027-01-09T08:00Z', 'endDate': '2027-02-10T07:59Z', 'entries': post}]

    def scoreboard(self, week=None):
        w = week or self.cur_week
        out = {'season': {'year': SEASON, 'type': 2}, 'week': {'number': w}, 'events': [self._event(g) for g in self.weeks[w]]}
        if week is None: out['leagues'] = [{'calendar': self._calendar()}]
        return out

    def summary(self, eid):
        g = next((g for w in self.weeks.values() for g in w if g['id'] == eid), None)
        if not g: return None
        box = self.boxes.get(eid)
        ev = self._event(g)
        comp = ev['competitions'][0]
        out = {'header': {'id': eid, 'season': {'year': SEASON, 'type': 2}, 'week': g['week'],
                          'competitions': [{'id': eid, 'date': comp['date'], 'status': comp['status'], 'competitors': [{'homeAway': c['homeAway'], 'team': c['team'], 'score': c['score']} for c in comp['competitors']]}]},
               'pickcenter': [{'details': comp['odds'][0]['details'], 'overUnder': g['total']}],
               'gameInfo': {'weather': ev.get('weather')} if ev.get('weather') else {}, 'injuries': []}
        if box:
            players = []
            for side in ('home', 'away'):
                team = g[side]
                stats = box[side][0]
                rows = list(stats.values())
                def cat(name, keys, fn, pick):
                    ath = [{'athlete': {'id': s['p']['id'], 'displayName': s['p']['name']}, 'stats': fn(s)} for s in rows if pick(s)]
                    tot = None
                    if name == 'receiving':
                        tot = [str(sum(s['rec'] for s in rows)), str(sum(s['reYd'] for s in rows)), str(sum(s['reTd'] for s in rows)), '0', str(sum(s['tgt'] for s in rows))]
                    return {'name': name, 'keys': keys, 'labels': [], 'totals': tot or [], 'athletes': ath}
                players.append({'team': {'abbreviation': team}, 'statistics': [
                    cat('passing', ['completions/passingAttempts', 'passingYards', 'passingTouchdowns', 'interceptions', 'sacks-sackYardsLost'],
                        lambda s: [f"{s['cmp']}/{s['att']}", str(s['pYd']), str(s['pTd']), str(s['int']), f"{s['sk']}-{s['sk'] * 7}"], lambda s: s['att'] > 0),
                    cat('rushing', ['rushingAttempts', 'rushingYards', 'rushingTouchdowns', 'longRushing'],
                        lambda s: [str(s['car']), str(s['rYd']), str(s['rTd']), str(s['rLg'])], lambda s: s['car'] > 0),
                    cat('receiving', ['receptions', 'receivingYards', 'receivingTouchdowns', 'longReception', 'receivingTargets'],
                        lambda s: [str(s['rec']), str(s['reYd']), str(s['reTd']), str(s['reLg']), str(s['tgt'])], lambda s: s['tgt'] > 0),
                    cat('kicking', ['fieldGoalsMade/fieldGoalAttempts', 'extraPointsMade/extraPointAttempts'],
                        lambda s: [f"{s['fgm']}/{s['fga']}", f"{s['xpm']}/{s['xpa']}"], lambda s: s['p']['pos'] == 'K')]})
            out['boxscore'] = {'players': players}
        else:
            out['boxscore'] = {'players': []}
        return out

    def roster(self, tid):
        abbr = next(t[0] for t in TEAMS if t[1] == tid)
        items = []
        for p in self.players[abbr]:
            st = self.status.get(p['id'])
            items.append({'id': p['id'], 'displayName': p['name'], 'position': {'abbreviation': p['pos']}, 'jersey': str(10 + p['i']),
                          'injuries': [{'status': st}] if st else [], 'status': {'type': 'active'}})
        return {'athletes': [{'position': 'offense', 'items': items}]}

    def depth(self, tid):
        abbr = next(t[0] for t in TEAMS if t[1] == tid)
        pos = {}
        for p in self.players[abbr]:
            key = p['slot'] if p['pos'] != 'WR' else ('wr1' if p['i'] in (5, 8) else 'wr2' if p['i'] == 6 else 'wr3')
            pos.setdefault(key, {'athletes': []})['athletes'].append({'id': p['id']})
        k = pos.pop('pk')
        return {'depthchart': [{'positions': pos}, {'positions': {'pk': k}}]}

    def finish_game(self, eid):
        """Turn a scheduled game of the current week into a final with a box score (simulates a game ending mid-test)."""
        g = next(g for g in self.weeks[self.cur_week] if g['id'] == eid)
        self.boxes[eid] = self._box(g, self.cur_week)

    def respond(self, url):
        m = re.search(r'/sports/football/nfl/(.*)$', url)
        if not m: return 404, None
        path = m.group(1)
        if path.startswith('scoreboard'):
            wk = re.search(r'week=(\d+)', path)
            return 200, self.scoreboard(int(wk.group(1)) if wk else None)
        if path.startswith('summary'):
            eid = re.search(r'event=(\d+)', path).group(1)
            s = self.summary(eid)
            return (200, s) if s else (404, None)
        mm = re.match(r'teams/(\d+)/(roster|depthcharts)', path)
        if mm:
            tid = int(mm.group(1))
            return 200, self.roster(tid) if mm.group(2) == 'roster' else self.depth(tid)
        return 404, None


if __name__ == '__main__':
    m = Mock()
    print(len(m.boxes), 'final games;', sum(len(v) for v in m.weeks.values()), 'scheduled')
    s = m.summary(m.weeks[3][2]['id'])
    print(json.dumps(s['boxscore']['players'][0]['statistics'][2]['athletes'][:2]))
    print(m.scoreboard()['events'][0]['competitions'][0]['odds'])
