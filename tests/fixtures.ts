import { readFile } from 'node:fs/promises'
import type { PGlite } from '@electric-sql/pglite'

export async function seedNba(db: PGlite) {
  await db.exec(await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8'))
  await db.exec(await readFile(new URL('../db/007_season_player_impact.sql', import.meta.url), 'utf8'))
  await db.exec(`
    INSERT INTO nba_games (game_id,season,game_date,season_type,home_team_id,home_team,away_team_id,away_team,home_score,away_score)
    VALUES ('g1','2023-24','2023-11-01','Regular Season',1,'AAA',2,'BBB',100,90),
      ('g2','2023-24','2023-11-02','Regular Season',1,'AAA',2,'BBB',100,90),
      ('g3','2024-25','2024-11-01','Regular Season',1,'AAA',2,'BBB',100,90),
      ('old','1970-71','1970-11-01','Regular Season',1,'AAA',2,'BBB',100,90);
    INSERT INTO nba_player_games (game_id,player_id,player_name,team_id,team,opponent_id,opponent,played,minutes,points,rebounds,assists,fg_made,fg_attempted,three_made,three_attempted,ft_attempted,turnovers)
    VALUES ('g1',1,'A',1,'AAA',2,'BBB',true,20,10,5,4,4,5,2,3,0,1),
      ('g2',1,'A',1,'AAA',2,'BBB',true,30,20,5,6,8,20,4,10,0,3),
      ('g3',1,'A',1,'AAA',2,'BBB',true,10,8,2,2,4,4,0,0,0,0),
      ('g1',2,'B',1,'AAA',2,'BBB',true,10,0,1,2,0,0,0,0,0,0),
      ('g2',2,'B',1,'AAA',2,'BBB',true,10,2,1,2,1,2,0,1,NULL,1),
      ('g1',3,'DNP',1,'AAA',2,'BBB',false,0,0,0,0,0,0,0,0,0,0),
      ('old',4,'Historical',1,'AAA',2,'BBB',true,20,12,3,3,6,10,0,0,0,0);
    INSERT INTO nba_team_games (game_id,team_id,team,opponent_id,opponent,points,fg_made,fg_attempted,three_made,three_attempted,ft_attempted,assists,turnovers)
    SELECT game_id,1,'AAA',2,'BBB',100,40,80,10,30,20,20,10 FROM nba_games;
    INSERT INTO nba_team_games (game_id,team_id,team,opponent_id,opponent,points,fg_made,fg_attempted,three_made,three_attempted,ft_attempted,assists,turnovers)
    SELECT game_id,2,'BBB',1,'AAA',90,35,80,5,25,20,15,15 FROM nba_games;
    UPDATE nba_player_games SET ft_made=0,offensive_rebounds=1,defensive_rebounds=rebounds-1,steals=1,blocks=1,personal_fouls=2 WHERE player_id=1;
    UPDATE nba_team_games SET offensive_rebounds=10,ft_made=10,defensive_rebounds=30,rebounds=40,steals=6,blocks=4,personal_fouls=20;
    INSERT INTO season_player_impact(league,player_id,season,stage,metric,value,games_played,source_url,model_version)
      VALUES ('NBA',1,2023,'Regular Season','PER',21,2,'https://example.com/test','test'),
             ('NBA',1,2023,'Combined','OpenRAPM',4.5,2,'https://example.com/test','test'),
             ('NBA',1,2024,'Regular Season','PER',22,2,'https://example.com/test','test');
  `)
}

export async function seedWnba(db: PGlite) {
  await db.exec((await readFile(new URL('../db/schema.sql',import.meta.url),'utf8')).replaceAll('nba_','wnba_'))
  await db.exec(`
    INSERT INTO wnba_games SELECT game_id,substring(season,1,4),game_date,season_type,home_team_id,home_team,away_team_id,away_team,home_score,away_score,source FROM nba_games WHERE game_id<>'old';
    INSERT INTO wnba_player_games SELECT * FROM nba_player_games WHERE game_id<>'old';
    INSERT INTO wnba_team_games SELECT * FROM nba_team_games WHERE game_id<>'old';
  `)
}

export async function seedNfl(db: PGlite) {
  await db.exec(await readFile(new URL('../db/003_nfl.sql',import.meta.url),'utf8'))
  await db.exec(await readFile(new URL('../db/005_nfl_kicking_completeness.sql',import.meta.url),'utf8'))
  await db.exec(await readFile(new URL('../db/006_nfl_advanced_components.sql',import.meta.url),'utf8'))
  await db.exec(`
    INSERT INTO nfl_games(game_id,season,game_date,season_type,home_team,away_team,home_score,away_score)
    VALUES ('n1',2023,'2023-09-01','Regular Season','KC','BUF',30,20),
      ('n2',2024,'2024-09-01','Regular Season','KC','BUF',30,20),
      ('old',1998,'1998-09-01','Regular Season','KC','BUF',30,20);
    INSERT INTO nfl_player_games(game_id,player_id,player_name,team,opponent,passing_attempts,passing_yards,passing_touchdowns,passing_interceptions,targets,receptions,receiving_yards)
    VALUES ('n1','q','QB','KC','BUF',10,100,2,0,0,0,0),
      ('n2','q','QB','KC','BUF',30,180,1,2,0,0,0),
      ('old','q','QB','KC','BUF',20,200,1,0,0,0,0),
      ('n1','r','WR','KC','BUF',0,0,0,0,10,6,90),
      ('n2','r','WR','KC','BUF',0,0,0,0,5,4,40),
      ('n1','m','Missing','KC','BUF',10,100,1,NULL,NULL,NULL,NULL);
    INSERT INTO nfl_team_games(game_id,team,opponent,points,points_allowed,passing_attempts,passing_yards,passing_touchdowns,interceptions_thrown,rushing_attempts,rushing_yards)
    SELECT game_id,'KC','BUF',30,20,20,160,2,1,25,100 FROM nfl_games;
    UPDATE nfl_player_games SET completions=5,sacks_taken=2,sack_yards_lost=12,passing_epa=4,passing_air_yards=90,passing_first_downs=4 WHERE player_id='q' AND game_id='n1';
    UPDATE nfl_player_games SET completions=15,sacks_taken=3,sack_yards_lost=20,passing_epa=-3,passing_air_yards=180,passing_first_downs=8 WHERE player_id='q' AND game_id='n2';
    UPDATE nfl_player_games SET rushing_yards=5,rushing_attempts=1,receiving_touchdowns=1,rushing_touchdowns=0 WHERE player_id='r' AND game_id='n1';
    UPDATE nfl_player_games SET rushing_yards=10,rushing_attempts=2,receiving_touchdowns=1,rushing_touchdowns=0 WHERE player_id='r' AND game_id='n2';
  `)
}

