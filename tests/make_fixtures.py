"""Build ESPN-shaped JSON fixtures (shapes confirmed against live ESPN responses on 2026-12-07)."""
import json, math, random, os
from datetime import datetime, timedelta, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
FIX = os.path.join(HERE, 'fixtures')
GEN = os.path.join(FIX, 'gen')
os.makedirs(GEN, exist_ok=True)

def dump(path, obj):
    with open(path, 'w') as f:
        json.dump(obj, f)

ESPN_TEAM_IDS = dict(ATL=1, BOS=2, NOP=3, CHI=4, CLE=5, DAL=6, DEN=7, DET=8, GSW=9, HOU=10, IND=11, LAC=12, LAL=13, MIA=14, MIL=15,
                     MIN=16, BKN=17, NYK=18, ORL=19, PHI=20, PHX=21, POR=22, SAC=23, SAS=24, OKC=25, UTA=26, WAS=27, TOR=28, MEM=29, CHA=30)
ESPN_SHORT = dict(GSW='GS', NOP='NO', NYK='NY', SAS='SA', UTA='UTAH', WAS='WSH')

LABELS = ["MIN", "FG", "FG%", "3PT", "3P%", "FT", "FT%", "REB", "AST", "BLK", "STL", "PF", "TO", "PTS"]
NAMES = ["minutes", "fieldGoalsMade-fieldGoalsAttempted", "fieldGoalPct", "threePointFieldGoalsMade-threePointFieldGoalsAttempted",
         "threePointPct", "freeThrowsMade-freeThrowsAttempted", "freeThrowPct", "totalRebounds", "assists", "blocks", "steals",
         "fouls", "turnovers", "points"]

# ---------------------------------------------------------------- unit-test fixtures (hand-written, real shapes)
def event_meta(eid, iso, at_vs, opp, team, result='W', score='110-100'):
    return {"id": eid, "links": [], "atVs": at_vs, "gameDate": iso, "score": score, "homeTeamId": "1", "awayTeamId": "2",
            "homeTeamScore": "110", "awayTeamScore": "100", "gameResult": result,
            "opponent": {"abbreviation": ESPN_SHORT.get(opp, opp), "displayName": opp}, "leagueName": "NBA",
            "leagueAbbreviation": "NBA", "leagueShortName": "NBA", "team": {"abbreviation": team}}

jokic_log = {
    "filters": [], "labels": LABELS, "names": NAMES, "displayNames": LABELS,
    "events": {
        "401910077": event_meta("401910077", "2026-12-03T00:00:00.000+00:00", "@", "PHI", "DEN", "L", "119-103"),
        "401910062": event_meta("401910062", "2026-12-02T00:00:00.000+00:00", "@", "DET", "DEN", "L", "112-99"),
        "401909957": event_meta("401909957", "2026-11-28T01:00:00.000+00:00", "vs", "MEM", "DEN", "W", "120-111"),
        "401800001": event_meta("401800001", "2026-10-10T23:00:00.000+00:00", "vs", "LAL", "DEN", "W", "101-99"),
    },
    "seasonTypes": [
        {"displayName": "2026-27 Regular Season", "displayTeam": "DEN", "summary": {}, "categories": [
            {"displayName": "december", "type": "event", "splitType": "december",
             "events": [{"eventId": "401910077", "stats": ["39", "6-11", "54.5", "1-1", "100.0", "5-6", "83.3", "13", "11", "2", "1", "1", "6", "18"]}],
             "totals": ["39.0", "6.0-11.0", "54.5", "1.0-1.0", "100.0", "5.0-6.0", "83.3", "13.0", "11.0", "2.0", "1.0", "1.0", "6.0", "18.0"]},
            {"displayName": "november", "type": "event", "splitType": "november",
             "events": [{"eventId": "401910062", "stats": ["37", "11-20", "55.0", "2-5", "40.0", "6-7", "85.7", "15", "9", "1", "2", "3", "4", "30"]},
                        {"eventId": "401909957", "stats": ["35", "10-16", "62.5", "1-2", "50.0", "4-4", "100.0", "12", "13", "0", "1", "2", "3", "25"]}],
             "totals": []}]},
        {"displayName": "2026-27 Preseason", "categories": [
            {"displayName": "Preseason", "type": "event",
             "events": [{"eventId": "401800001", "stats": ["20", "4-8", "50.0", "0-1", "0.0", "2-2", "100.0", "6", "5", "0", "0", "1", "2", "10"]}]}]}
    ]}
dump(os.path.join(FIX, 'gamelog_3112335.json'), jokic_log)

def competitor(abbr, home_away, rec, score="0"):
    return {"homeAway": home_away, "score": score, "team": {"id": str(ESPN_TEAM_IDS[abbr]), "abbreviation": ESPN_SHORT.get(abbr, abbr)},
            "records": [{"name": "overall", "abbreviation": "Game", "type": "total", "summary": rec},
                        {"name": "Home", "type": "home", "summary": "0-0"}]}

def sb_event(eid, iso, away, home, arec, hrec, state, detail, odds=None, ascore="0", hscore="0"):
    comp = {"competitors": [competitor(home, "home", hrec, hscore), competitor(away, "away", arec, ascore)]}
    if odds:
        comp["odds"] = [odds]
    return {"id": eid, "date": iso, "name": f"{away} at {home}", "status": {"type": {"state": state, "shortDetail": detail}},
            "competitions": [comp]}

def odds(details, ou, spread):
    return {"provider": {"id": "40", "name": "DraftKings"}, "details": details, "overUnder": ou, "spread": spread,
            "awayTeamOdds": {"favorite": False, "underdog": True}, "homeTeamOdds": {"favorite": True, "underdog": False},
            "moneyline": {}, "pointSpread": {}, "total": {}}

sb_1207 = {"leagues": [], "season": {"year": 2027, "type": 2}, "day": {"date": "2026-12-07"}, "events": [
    sb_event("401937104", "2026-12-08T00:30Z", "CHA", "TOR", "5-15", "8-13", "pre", "12/7 - 7:30 PM EST", odds("TOR -6.5", 208.5, -6.5)),
    sb_event("401937103", "2026-12-08T00:00Z", "MIA", "IND", "14-7", "8-14", "pre", "12/7 - 7:00 PM EST", odds("IND -1.5", 236.5, -1.5)),
    sb_event("401937105", "2026-12-08T01:00Z", "BKN", "CHI", "6-15", "8-13", "pre", "12/7 - 8:00 PM EST", odds("CHI -3.5", 230.5, -3.5)),
    sb_event("401937106", "2026-12-08T01:00Z", "GSW", "NOP", "11-10", "7-16", "pre", "12/7 - 8:00 PM EST", odds("GS -3.5", 231.5, 3.5)),
]}
dump(os.path.join(FIX, 'scoreboard_20261207.json'), sb_1207)

sb_1206 = {"leagues": [], "day": {"date": "2026-12-06"}, "events": [
    sb_event("401937090", "2026-12-07T02:00Z", "SAC", "DEN", "2-20", "12-9", "post", "Final", None, "104", "126"),
    sb_event("401937091", "2026-12-07T00:00Z", "LAL", "OKC", "17-6", "11-12", "post", "Final", None, "118", "121"),
]}
dump(os.path.join(FIX, 'scoreboard_20261206.json'), sb_1206)

summary_final = {"boxscore": {"players": [
    {"team": {"abbreviation": "DEN"}, "statistics": [{"labels": ["MIN", "FG", "3PT", "FT", "OREB", "DREB", "REB", "AST", "STL", "BLK", "TO", "PF", "+/-", "PTS"],
     "athletes": [
         {"athlete": {"displayName": "Nikola Jokic"}, "stats": ["36", "12-19", "1-3", "6-7", "3", "11", "14", "9", "1", "1", "3", "2", "+15", "31"], "didNotPlay": False},
         {"athlete": {"displayName": "Jamal Murray"}, "stats": ["34", "9-20", "3-8", "2-2", "0", "4", "4", "7", "1", "0", "2", "1", "+10", "23"], "didNotPlay": False},
         {"athlete": {"displayName": "Bench Guy"}, "stats": [], "didNotPlay": True}]}]},
    {"team": {"abbreviation": "SAC"}, "statistics": [{"labels": ["MIN", "FG", "3PT", "FT", "OREB", "DREB", "REB", "AST", "STL", "BLK", "TO", "PF", "+/-", "PTS"],
     "athletes": [
         {"athlete": {"displayName": "Domantas Sabonis"}, "stats": ["24", "4-7", "0-0", "2-2", "2", "6", "8", "5", "0", "0", "3", "5", "-22", "10"], "didNotPlay": False}]}]}]}}
dump(os.path.join(FIX, 'summary_final.json'), summary_final)

nyk_roster = {"timestamp": "", "status": "success", "season": {}, "coach": [], "team": {"abbreviation": "NY"}, "athletes": [
    {"id": "3136195", "fullName": "Karl-Anthony Towns", "displayName": "Karl-Anthony Towns", "position": {"abbreviation": "C"},
     "status": {"id": "1", "name": "Active", "type": "active"}, "injuries": [{"status": "Day-To-Day", "date": "2026-11-22T18:09Z"}]},
    {"id": "3934719", "fullName": "OG Anunoby", "displayName": "OG Anunoby", "position": {"abbreviation": "F"},
     "status": {"id": "1", "name": "Active", "type": "active"}, "injuries": [{"status": "Out", "date": "2026-11-22T18:13Z"}]},
    {"id": "3934672", "fullName": "Jalen Brunson", "displayName": "Jalen Brunson", "position": {"abbreviation": "G"},
     "status": {"id": "1", "name": "Active", "type": "active"}, "injuries": []},
]}
dump(os.path.join(FIX, 'roster_NYK.json'), nyk_roster)

# ---------------------------------------------------------------- browser-test fixtures (generated)
# (name, pos, min, pts, reb, ast, tpm, status)
PLAYERS = {
    'MIA': [('Bam Adebayo', 'C', 34, 19.4, 8.3, 3.5, 0.5), ('Giannis Antetokounmpo', 'F', 34, 28.5, 11.2, 6.4, 0.4), ('Davion Mitchell', 'G', 35.5, 11.2, 3.0, 8.7, 1.6),
            ('Bobby Portis', 'F', 25, 14.1, 7.0, 1.5, 1.8), ('Pelle Larsson', 'G', 24, 9.0, 3.0, 2.1, 1.2)],
    'IND': [('Pascal Siakam', 'F', 34.6, 21.3, 7.1, 4.0, 1.2), ('Ivica Zubac', 'C', 31.4, 15.2, 11.0, 2.0, 0.0), ('Andrew Nembhard', 'G', 31, 12.4, 3.1, 6.2, 1.3),
            ('Aaron Nesmith', 'F', 27, 11.0, 4.0, 1.5, 2.0), ('Tyrese Haliburton', 'G', 0, 0, 0, 0, 0, 'Out')],
    'CHA': [('Coby White', 'G', 34.6, 22.0, 3.5, 5.0, 3.0), ('Moussa Diabate', 'C', 30.2, 8.1, 12.4, 2.0, 0.0), ('Brandon Miller', 'F', 33, 20.0, 5.0, 3.2, 3.0),
            ('Kon Knueppel', 'G', 30, 15.0, 4.0, 3.0, 2.6)],
    'TOR': [('Scottie Barnes', 'F', 35.2, 19.4, 8.0, 6.1, 1.0), ('Kawhi Leonard', 'F', 33, 24.1, 6.2, 3.5, 2.2), ('RJ Barrett', 'G', 32, 18.0, 5.0, 3.0, 1.8),
            ('Jakob Poeltl', 'C', 28, 12.0, 9.2, 3.0, 0.0)],
    'BKN': [('Julius Randle', 'F', 33.6, 22.2, 8.1, 5.0, 1.6), ('Michael Porter Jr.', 'F', 33.2, 20.1, 7.0, 2.0, 3.0), ('Mikel Brown Jr.', 'G', 32.4, 15.0, 3.0, 6.0, 1.9),
            ('Nic Claxton', 'C', 0, 0, 0, 0, 0, 'Out')],
    'CHI': [('Josh Giddey', 'G', 33.1, 16.2, 8.0, 7.5, 1.4), ('Matas Buzelis', 'F', 31, 17.0, 6.0, 2.0, 2.0), ('Nikola Vucevic', 'C', 30, 17.1, 9.6, 3.0, 1.5),
            ('Patrick Williams', 'F', 25, 9.0, 4.0, 1.5, 1.2)],
    'GSW': [('Stephen Curry', 'G', 33.8, 27.0, 4.5, 5.6, 4.6, 'Questionable'), ('Yaxel Lendeborg', 'F', 32.6, 19.3, 7.4, 2.0, 1.0),
            ('Brandin Podziemski', 'G', 31.2, 12.0, 5.5, 4.0, 1.5), ('Draymond Green', 'F', 28, 8.0, 6.5, 6.0, 0.8)],
    'NOP': [('Zion Williamson', 'F', 32.8, 24.0, 7.0, 5.0, 0.2), ('Trey Murphy III', 'F', 34.5, 21.0, 5.0, 3.0, 3.3), ('Jordan Poole', 'G', 29, 18.0, 3.0, 4.0, 3.0),
            ('Yves Missi', 'C', 26, 9.0, 8.0, 1.5, 0.0)],
    'DEN': [('Nikola Jokic', 'C', 36.4, 29.0, 12.5, 10.0, 1.5), ('Jamal Murray', 'G', 35.2, 24.9, 4.2, 6.0, 2.8)],
    'SAC': [('Domantas Sabonis', 'C', 31, 16.0, 13.0, 5.5, 0.3), ('Darius Acuff Jr.', 'G', 36, 22.0, 3.5, 6.5, 2.0)],
    'NYK': [('Karl-Anthony Towns', 'C', 33, 22.0, 13.3, 3.0, 2.0), ('Jalen Brunson', 'G', 34.8, 25.3, 3.0, 6.0, 2.4)],
}
next_id = [4400000]
def pid(name):
    if name == 'Nikola Jokic':
        return '3112335'
    if name == 'Karl-Anthony Towns':
        return '3136195'
    next_id[0] += 1
    return str(next_id[0])

def poisson(rng, lam):
    if lam <= 0:
        return 0
    L, k, p = math.exp(-lam), 0, 1.0
    while True:
        k += 1
        p *= rng.random()
        if p <= L:
            return k - 1

def binom(rng, n, p):
    return sum(1 for _ in range(max(0, int(n))) if rng.random() < p)

roster_index = {}
for team, plist in PLAYERS.items():
    athletes = []
    for entry in plist:
        name, pos, mins, pts, reb, ast, tpm = entry[:7]
        status = entry[7] if len(entry) > 7 else None
        aid = pid(name)
        athletes.append({"id": aid, "fullName": name, "displayName": name, "position": {"abbreviation": pos},
                         "status": {"id": "1", "name": "Active", "type": "active"},
                         "injuries": ([{"status": status, "date": "2026-12-06T18:00Z"}] if status else [])})
        roster_index[aid] = (team, name, mins, pts, reb, ast, tpm)
    dump(os.path.join(GEN, f'roster_{ESPN_TEAM_IDS[team]}.json'), {"team": {"abbreviation": ESPN_SHORT.get(team, team)}, "athletes": athletes})

for aid, (team, name, mins, pts, reb, ast, tpm) in roster_index.items():
    if mins <= 0:
        dump(os.path.join(GEN, f'gamelog_{aid}.json'), {"filters": [], "labels": LABELS, "names": NAMES, "events": {}, "seasonTypes": []})
        continue
    rng = random.Random(int(aid))
    events, cats = {}, {}
    start = datetime(2026, 10, 22, 23, 30, tzinfo=timezone.utc)
    opps = [t for t in ESPN_TEAM_IDS if t != team]
    for g in range(22):
        tip = start + timedelta(days=2 * g + (g % 3 == 0))
        if tip >= datetime(2026, 12, 7, 20, 0, tzinfo=timezone.utc):
            break
        eid = f"4019{aid[-4:]}{g:02d}"
        opp = opps[(g * 7 + int(aid[-2:])) % len(opps)]
        iso = tip.strftime('%Y-%m-%dT%H:%M:%S.000+00:00')
        events[eid] = event_meta(eid, iso, '@' if g % 2 else 'vs', opp, ESPN_SHORT.get(team, team), 'W' if rng.random() < 0.5 else 'L')
        m = max(8, round(rng.gauss(mins, 3.2)))
        scale = m / mins
        tpa = poisson(rng, tpm / 0.36 * scale) if tpm > 0 else 0
        t_made = binom(rng, tpa, 0.36)
        ft_mean = 0.18 * pts * scale
        fta = poisson(rng, ft_mean / 0.8)
        ftm = binom(rng, fta, 0.8)
        two_pts = max(1.0, pts - 3 * tpm - 0.18 * pts)
        fga2 = poisson(rng, two_pts / (2 * 0.52) * scale)
        fgm2 = binom(rng, fga2, 0.52)
        p_ = 2 * fgm2 + 3 * t_made + ftm
        r_ = poisson(rng, reb * scale * rng.uniform(0.8, 1.2))
        a_ = poisson(rng, ast * scale * rng.uniform(0.8, 1.2))
        stats = [str(m), f"{fgm2 + t_made}-{fga2 + tpa}", "50.0", f"{t_made}-{tpa}", "36.0", f"{ftm}-{fta}", "80.0", str(r_), str(a_),
                 str(poisson(rng, 0.6)), str(poisson(rng, 0.9)), str(min(6, poisson(rng, 2.3))), str(poisson(rng, 2.0)), str(p_)]
        month = tip.astimezone(timezone(timedelta(hours=-5))).strftime('%B').lower()
        cats.setdefault(month, []).append({"eventId": eid, "stats": stats})
    order = sorted(cats.keys(), key=lambda k: ['october', 'november', 'december'].index(k), reverse=True)
    st = [{"displayName": "2026-27 Regular Season", "categories": [{"displayName": k, "type": "event", "splitType": k, "events": list(reversed(cats[k])), "totals": []} for k in order]}]
    dump(os.path.join(GEN, f'gamelog_{aid}.json'), {"filters": [], "labels": LABELS, "names": NAMES, "displayNames": LABELS, "events": events, "seasonTypes": st})

dump(os.path.join(GEN, 'index.json'), {aid: {"team": v[0], "name": v[1]} for aid, v in roster_index.items()})
print('fixtures written:', len(roster_index), 'players')
