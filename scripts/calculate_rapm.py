"""Compute independent possession-weighted offensive and defensive RAPM.
Input: authorized full-season lineup stint CSV (game_id, offense_ids, defense_ids,
possessions, points). IDs are space-separated NBA/WNBA internal numeric IDs.
One row per offensive lineup stint; each possession must be counted once.
The expected game count is independently verified, not inferred from input.
"""
import argparse
import csv
import math
from collections import defaultdict
from import_season_impact import FIELDS

def fit(rows, alpha, verified_game_count):
    import numpy as np
    stints=[]; players=set(); games=set(); player_games=defaultdict(set)
    if not math.isfinite(alpha) or alpha<=0:raise ValueError('Ridge penalty must be positive')
    for r in rows:
        game=r['game_id'].strip()
        off=tuple(map(int,r['offense_ids'].split()));defense=tuple(map(int,r['defense_ids'].split()))
        poss=float(r['possessions']);pts=float(r['points'])
        if not game or len(off)!=5 or len(defense)!=5 or len(set(off+defense))!=10 or min(off+defense)<=0 or not math.isfinite(poss) or poss<=0 or not math.isfinite(pts) or pts<0:
            raise ValueError('Invalid stint, lineups, possessions or scoring')
        games.add(game);players.update(off+defense)
        for pid in off+defense:player_games[pid].add(game)
        stints.append((off,defense,poss,pts))
    if len(games)!=verified_game_count or not games: raise ValueError('Incomplete verified game inventory')
    ids=sorted(players);index={p:i for i,p in enumerate(ids)};n=len(ids)
    # Accumulate weighted normal equations without materializing dense stint × player matrix.
    xtx=np.zeros((2*n+1,2*n+1));xty=np.zeros(2*n+1)
    signs=np.array([1]*5+[-1]*5+[1],dtype=float)
    for off,defense,poss,pts in stints:
        cols=[index[p] for p in off]+[n+index[p] for p in defense]+[2*n]
        xtx[np.ix_(cols,cols)]+=poss*np.outer(signs,signs)
        xty[cols]+=100*pts*signs
    xtx[np.arange(2*n),np.arange(2*n)]+=alpha
    coef=np.linalg.solve(xtx,xty)
    return {p:(float(coef[i]+coef[n+i]),float(coef[i]),float(coef[n+i]),len(player_games[p])) for i,p in enumerate(ids)}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('stints')
    p.add_argument('--league',choices=['NBA','WNBA'],required=True)
    p.add_argument('--season',type=int,required=True)
    p.add_argument('--stage',choices=['Regular Season','Playoffs'],required=True)
    p.add_argument('--verified-game-count',type=int,required=True)
    p.add_argument('--alpha',type=float,default=1000)
    p.add_argument('--source-url',required=True)
    p.add_argument('--source-version',required=True)
    p.add_argument('--output',required=True)
    args=p.parse_args()
    if not args.source_url.startswith('https://'):p.error('Supply authorized lineup source provenance')
    with open(args.stints,newline='',encoding='utf8') as f:
        ratings=fit(csv.DictReader(f),args.alpha,args.verified_game_count)
    version=f'stat-finder-rapm-v1-alpha-{args.alpha:g}-{args.source_version}'
    with open(args.output,'x',newline='',encoding='utf8') as f:
        w=csv.DictWriter(f,fieldnames=FIELDS);w.writeheader()
        for pid,(total,o,d,games) in ratings.items():
            for metric,value in [('RAPM',total),('O-RAPM',o),('D-RAPM',d)]:
                w.writerow(dict(zip(FIELDS,(args.league,pid,args.season,args.stage,metric,format(value,'.6f'),games,args.source_url,version))))
    print(f'Computed {len(ratings)} independent player RAPM ratings; validate against held-out stints and reference seasons before import.')
if __name__=='__main__':main()
