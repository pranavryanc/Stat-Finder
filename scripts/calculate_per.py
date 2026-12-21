"""Full-season modern box-score PER calculation (Hollinger/Basketball Reference method).
Read-only extraction, caller-provided verified game count, no writes to PostgreSQL.
Calculate each player-team stint, pace-adjust and minute-weight across stints.
"""
import argparse
import csv
import math
import os
from collections import defaultdict
from import_season_impact import FIELDS

# Explicit source: https://www.basketball-reference.com/about/per.html
KEYS=('points','fg_made','fg_attempted','three_made','ft_made','ft_attempted','offensive_rebounds','rebounds','assists','steals','blocks','turnovers','personal_fouls')
def calculate(teams,players):
    if not teams or not players: raise ValueError('No full season data')
    for r in [*teams,*players]:
        for k in (*KEYS,'minutes'):
            if r[k] is None or not math.isfinite(float(r[k])) or r[k]<0: raise ValueError(f'Invalid/missing {k}')
    totals={k:sum(float(t[k]) for t in teams) for k in KEYS}
    factor=2/3-.5*(totals['assists']/totals['fg_made'])/(2*totals['fg_made']/totals['ft_made'])
    vop=totals['points']/(totals['fg_attempted']-totals['offensive_rebounds']+totals['turnovers']+.44*totals['ft_attempted'])
    drb=(totals['rebounds']-totals['offensive_rebounds'])/totals['rebounds']
    by_team={r['team_id']:r for r in teams}
    if len(by_team)!=len(teams): raise ValueError('Duplicate team context')
    league_pace=sum(float(t['pace'])*float(t['minutes']) for t in teams)/sum(float(t['minutes']) for t in teams)
    tm_minutes=defaultdict(float); weighted=defaultdict(float); minutes=defaultdict(float)
    for raw in players:
        r={k:float(raw[k]) for k in (*KEYS,'minutes')}
        tm=by_team[raw['team_id']]
        mp=r['minutes'];tm_minutes[raw['team_id']]+=mp
        if mp<=0: continue
        assist=float(tm['assists'])/float(tm['fg_made'])
        if not math.isfinite(float(tm['pace'])) or tm['pace']<=0: raise ValueError('Invalid team pace')
        # Hollinger scoring weights, league value of possession and rebound share.
        u=(r['three_made']+2/3*r['assists']+(2-factor*assist)*r['fg_made']
           +.5*r['ft_made']*(2-assist/3)
           -vop*r['turnovers']-vop*drb*(r['fg_attempted']-r['fg_made'])
           -.44*vop*(.44+.56*drb)*(r['ft_attempted']-r['ft_made'])
           +vop*(1-drb)*(r['rebounds']-r['offensive_rebounds'])
           +vop*drb*r['offensive_rebounds']+vop*r['steals']+vop*drb*r['blocks']
           -r['personal_fouls']*(totals['ft_made']/totals['personal_fouls']-.44*totals['ft_attempted']/totals['personal_fouls']*vop))
        weighted[raw['player_id']]+=u*league_pace/float(tm['pace'])
        minutes[raw['player_id']]+=mp
    for t in teams:
        if abs(tm_minutes[t['team_id']]-float(t['minutes']))>1: raise ValueError('Incomplete player minutes for a team')
    avg=sum(weighted.values())/sum(minutes.values())
    if not math.isfinite(avg) or avg<=0: raise ValueError('Invalid league PER normalization')
    return {pid:15*val/minutes[pid]/avg for pid,val in weighted.items()}

def load_season(conn,league,season,stage,expected_games):
    """Validate the modern imported fields; refuse incomplete team/player games."""
    from psycopg.rows import dict_row
    league=league.lower()
    if league not in ('nba','wnba'):raise ValueError('Unsupported league')
    reg=48 if league=='nba' else 40
    with conn.cursor(row_factory=dict_row) as c:
        c.execute(f"""SELECT game_id FROM {league}_games WHERE substring(season,1,4)::int=%s AND season_type=%s""",(season,stage))
        games={r['game_id'] for r in c.fetchall()}
        if len(games)!=expected_games or not games: raise ValueError('Game inventory differs from independently verified total')
        c.execute(f"""SELECT t.game_id,t.team_id,t.opponent_id,{','.join('t.'+k for k in KEYS)},t.defensive_rebounds
            FROM {league}_team_games t JOIN {league}_games g USING(game_id)
            WHERE substring(g.season,1,4)::int=%s AND g.season_type=%s""",(season,stage))
        team_games=c.fetchall()
        c.execute(f"""SELECT p.game_id,p.team_id,p.player_id,p.minutes,{','.join('p.'+k for k in KEYS)}
            FROM {league}_player_games p JOIN {league}_games g USING(game_id)
            WHERE substring(g.season,1,4)::int=%s AND g.season_type=%s AND p.played IS TRUE""",(season,stage))
        player_games=c.fetchall()
    teams_by_game={(r['game_id'],r['team_id']):r for r in team_games}
    if len(teams_by_game)!=2*len(games):raise ValueError('Missing/duplicate team games')
    team_minutes=defaultdict(float);team_players=defaultdict(int);stints={};player_game_ids=defaultdict(set)
    def zero():return {k:0. for k in (*KEYS,'minutes')}
    for r in player_games:
        key=(r['game_id'],r['team_id'])
        if key not in teams_by_game: raise ValueError('Unmatched player-team game')
        if any(r[k] is None or not math.isfinite(float(r[k])) or r[k]<0 for k in (*KEYS,'minutes')):raise ValueError('Missing/inconsistent player inputs')
        team_minutes[key]+=float(r['minutes']);team_players[key]+=1
        stint=stints.setdefault((r['player_id'],r['team_id']),dict(zero(),player_id=r['player_id'],team_id=r['team_id']))
        for k in (*KEYS,'minutes'):stint[k]+=float(r[k])
        player_game_ids[r['player_id']].add(r['game_id'])
    teams={}
    def gross(r,opp):
        fga,fta,orb,fg,tov=(float(r[k]) for k in ['fg_attempted','ft_attempted','offensive_rebounds','fg_made','turnovers'])
        dr=float(opp['defensive_rebounds'])
        if orb+dr<=0: raise ValueError('Undefined rebounding context')
        return fga+.4*fta-1.07*orb/(orb+dr)*(fga-fg)+tov
    for key,r in teams_by_game.items():
        opp=teams_by_game.get((r['game_id'],r['opponent_id']))
        if not opp or any(r[k] is None or r[k]<0 for k in (*KEYS,'defensive_rebounds')):raise ValueError('Missing team box score')
        mp=team_minutes[key]; other=team_minutes[(r['game_id'],r['opponent_id'])]
        duration=reg+5*round((mp/5-reg)/5)
        if team_players[key]<5 or duration<reg or abs(mp-5*duration)>1 or abs(other-5*duration)>1:raise ValueError('Invalid or incomplete team-game minutes')
        t=teams.setdefault(r['team_id'],dict(zero(),team_id=r['team_id'],poss=0.))
        for k in KEYS:t[k]+=float(r[k])
        t['minutes']+=mp;t['poss']+=(gross(r,opp)+gross(opp,r))/2
    for t in teams.values():t['pace']=reg*t['poss']/(t['minutes']/5)
    return list(teams.values()),list(stints.values()),{p:len(g) for p,g in player_game_ids.items()}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--league',choices=['NBA','WNBA'],required=True)
    p.add_argument('--season',type=int,required=True)
    p.add_argument('--stage',choices=['Regular Season','Playoffs'],default='Regular Season')
    p.add_argument('--verified-game-count',type=int,required=True)
    p.add_argument('--output',required=True)
    args=p.parse_args()
    if args.season<(1985 if args.league=='NBA' else 1997):p.error('Only modern complete-box-score seasons supported')
    url=os.environ.get('DATABASE_URL')
    if not url:p.error('Use DATABASE_URL with a read-only DB role')
    import psycopg
    with psycopg.connect(url) as conn:
        conn.read_only=True
        teams,players,counts=load_season(conn,args.league,args.season,args.stage,args.verified_game_count)
        values=calculate(teams,players)
    with open(args.output,'x',newline='',encoding='utf8') as f:
        w=csv.DictWriter(f,fieldnames=FIELDS);w.writeheader()
        for pid,value in sorted(values.items()):
            w.writerow(dict(zip(FIELDS,(args.league,pid,args.season,args.stage,'PER',format(value,'.6f'),counts[pid],'https://www.basketball-reference.com/about/per.html','stat-finder-per-v1'))))
    print(f'Calculated {len(values)} PER rows; verify representative seasons against an independent reference before importing.')
if __name__=='__main__':main()
