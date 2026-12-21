"""Import curated season values using stable IDs and validated full-season game counts.
Default is offline validation only. --apply requires the explicitly migrated DB.
"""
import argparse
import csv
import os
from collections import Counter
from decimal import Decimal, InvalidOperation
from urllib.parse import urlparse

METRICS={'PER','OWS','DWS','WS','WS/48','WS/40','BPM','OBPM','DBPM','VORP','RAPM','O-RAPM','D-RAPM','LEBRON','O-LEBRON','D-LEBRON','EPM','DPM','OpenRAPM','OpenRAPM-O','OpenRAPM-D'}
FIELDS=('league','player_id','season','stage','metric','value','games_played','source_url','model_version')
def validate(rows):
    seen=set(); output=[]
    for r in rows:
        if set(r)!=set(FIELDS): raise ValueError('Expected fields: '+','.join(FIELDS))
        league,stage,metric=r['league'],r['stage'],r['metric']
        player,year=int(r['player_id']),int(r['season'])
        if league not in ('NBA','WNBA') or player<=0 or not (1946 if league=='NBA' else 1997)<=year<=2100 or metric not in METRICS: raise ValueError('Invalid league, player, season or metric')
        if stage not in ('Regular Season','Playoffs','Combined') or (stage=='Combined')!=metric.startswith('OpenRAPM'): raise ValueError('Metric-stage mismatch')
        if metric.startswith('OpenRAPM') and league!='NBA': raise ValueError('OpenRAPM source covers NBA only')
        if (metric=='WS/48' and league!='NBA') or (metric=='WS/40' and league!='WNBA'): raise ValueError('League/WS rate mismatch')
        value=Decimal(str(r['value']))
        if not value.is_finite(): raise ValueError('Non-finite impact value')
        url=urlparse(r['source_url'])
        if url.scheme!='https' or not url.hostname or url.username or url.password or not str(r['model_version']).strip(): raise ValueError('Invalid provenance')
        games=int(r['games_played'])
        if games<=0: raise ValueError('Invalid games played')
        key=(league,player,year,stage,metric)
        if key in seen: raise ValueError(f'Duplicate canonical metric {key}')
        seen.add(key)
        output.append((*key,value,games,r['source_url'],r['model_version']))
    if not output: raise ValueError('No valid rows')
    return output

def apply(rows, url):
    import psycopg
    with psycopg.connect(url) as conn:
        with conn.cursor() as cur:
            inventory={}
            for league in sorted({r[0] for r in rows}):
                table=league.lower()
                # Table name comes from validated fixed enum only.
                cur.execute(f"""SELECT player_id, substring(g.season,1,4)::int, g.season_type,count(*)
                  FROM {table}_player_games p JOIN {table}_games g USING(game_id)
                  WHERE p.played IS TRUE GROUP BY player_id,g.season,g.season_type""")
                for player,year,stage,count in cur.fetchall():
                    inventory[(league,player,year,stage)]=count
                    key=(league,player,year,'Combined')
                    inventory[key]=inventory.get(key,0)+count
            payload=[]; absent=0; mismatch=0
            for league,player,year,stage,metric,value,games,source,version in rows:
                count=inventory.get((league,player,year,stage))
                if count is None: absent+=1;continue
                if games!=count: mismatch+=1;continue
                payload.append((league,player,year,stage,metric,value,count,source,version))
            print(f'Matched rows: {len(payload)}; IDs/seasons absent: {absent}; coverage mismatched: {mismatch}')
            if mismatch or absent: raise ValueError('Resolve unmatched rows before importing; no changes committed')
            cur.executemany("""INSERT INTO season_player_impact
                (league,player_id,season,stage,metric,value,games_played,source_url,model_version)
                VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s)
                ON CONFLICT (league,player_id,season,stage,metric) DO NOTHING""",payload)
            # Conflict is a no-op, never silently replace a previously selected model/version.
            print('Inserted',cur.rowcount,'new values; existing curated versions preserved')

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('file')
    p.add_argument('--apply',action='store_true')
    p.add_argument('--authorized-source',action='store_true',help='Confirm redistribution/import permission for every supplied value')
    args=p.parse_args()
    try:
        with open(args.file,newline='',encoding='utf-8-sig') as f: rows=validate(csv.DictReader(f))
        print('Rows by metric:',dict(Counter(r[4] for r in rows)))
        print('Season start range:',min(r[2] for r in rows),max(r[2] for r in rows))
        if args.apply:
            if not args.authorized_source: p.error('Import requires independently confirmed data redistribution permission')
            url=os.getenv('DATABASE_URL')
            if not url:p.error('DATABASE_URL must point to the explicitly approved migrated database')
            apply(rows,url)
        else: print('Offline dry run; no DB accessed. Verify license, actual game/ID coverage and model provenance before apply.')
    except (ValueError,KeyError,TypeError,InvalidOperation,OSError) as e:p.exit(1,f'Validation failed: {e}\n')
if __name__=='__main__':main()
