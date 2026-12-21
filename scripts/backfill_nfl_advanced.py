"""Backfill only nullable advanced fields on existing NFL rows; always dry-run unless --apply."""
import argparse
import os
from collections import Counter
from nfl_advanced_components import FIELDS, advanced_components

def main():
    import psycopg
    from ingest_nfl import load_player_week, records, normalize_team, s, n
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--start',type=int,required=True)
    parser.add_argument('--end',type=int,required=True)
    parser.add_argument('--apply',action='store_true')
    args=parser.parse_args()
    if not 2001<=args.start<=args.end<=2100:
        parser.error('Use an explicitly bounded season range, 2001 or later.')
    url=os.environ.get('DATABASE_URL')
    if not url: parser.error('DATABASE_URL is required; use a read-only role for dry runs.')
    cols=', '.join(FIELDS)
    with psycopg.connect(url) as conn:
        if not args.apply: conn.read_only=True
        for year in range(args.start,args.end+1):
            rows=records(load_player_week(year))
            with conn.cursor() as cur:
                cur.execute("""SELECT p.game_id,p.player_id,p.team,p.passing_attempts,p.rushing_attempts,p.targets,p.receptions,p.sacks_taken
                  FROM nfl_player_games p JOIN nfl_games g USING(game_id) WHERE g.season=%s""",(year,))
                existing={(r[0],r[1]):r[2:] for r in cur.fetchall()}
                matched=[]; stats=Counter(); seen=set(); missing=0; mismatched=0
                for r in rows:
                    key=(s(r,'game_id'),s(r,'player_id'))
                    if key not in existing: missing+=1; continue
                    if key in seen: raise ValueError(f'Duplicate source key {key}')
                    seen.add(key)
                    prev=existing[key]
                    comparable=(normalize_team(s(r,'team')),n(r,'attempts'),n(r,'carries','rushing_attempts'),n(r,'targets'),n(r,'receptions'),n(r,'sacks_suffered'))
                    if any(a != b for a,b in zip(prev,comparable)):
                        mismatched+=1
                        continue
                    vals=advanced_components(r)
                    for k,v in zip(FIELDS,vals):
                        if v is not None: stats[k]+=1
                    matched.append((*vals,*key))
                print(f'{year}: matched={len(matched)}, no existing row={missing}, mismatched={mismatched}; fields={dict(stats)}')
                if args.apply:
                    if mismatched: raise ValueError(f'{year}: mismatched box scores; investigate before applying')
                    # Do not erase any existing non-null value when a provider component is missing.
                    cur.executemany('UPDATE nfl_player_games SET '+', '.join(f'{k}=COALESCE(%s,{k})' for k in FIELDS)+' WHERE game_id=%s AND player_id=%s',matched)
        if not args.apply:
            conn.rollback()
            print('Dry run; no rows updated.')

if __name__=='__main__': main()
