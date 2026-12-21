// Local browser testing only. No real credentials or production database.
import { PGlite } from '@electric-sql/pglite'
import { seedNba, seedWnba, seedNfl } from './fixtures'
const db = new PGlite()
await seedNba(db)
await seedWnba(db)
await seedNfl(db)
// Browser-only pagination fixture (excluded from TS% >= 0.4 searches).
await db.exec(`
  INSERT INTO nba_games (game_id,season,game_date,season_type,home_team_id,home_team,away_team_id,away_team,home_score,away_score)
  SELECT 'extra-' || i, '2024-25', date '2025-01-01' + i, 'Regular Season', 1, 'AAA', 2, 'BBB', 100, 90
  FROM generate_series(1,2405) i;
  INSERT INTO nba_player_games (game_id,player_id,player_name,team_id,team,opponent_id,opponent,played,minutes,points,rebounds,assists,fg_made,fg_attempted,three_made,three_attempted,ft_attempted,turnovers)
  SELECT 'extra-' || i, 5, 'Pagination Fixture', 1,'AAA',2,'BBB',true,20,1,CASE WHEN i<=1900 THEN 2 ELSE i-1898 END,3,0,10,0,1,0,1
  FROM generate_series(1,2405) i;
`)
process.env.DATABASE_URL = 'postgresql://localhost/unused_browser_test_only'
process.env.PORT = '8787'
const { pool } = await import('../server/db')
pool.query = (async (sql: string, values?: unknown[]) => db.query(sql, values)) as typeof pool.query
await import('../server/index')
