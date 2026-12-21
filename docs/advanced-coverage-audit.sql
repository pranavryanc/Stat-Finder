-- Read-only inventory and NBA component completeness; no data is modified.
BEGIN READ ONLY;
SELECT 'NBA' AS league, MIN(season)::text AS first_season, MAX(season)::text AS latest_season, count(*) AS games FROM nba_games
UNION ALL SELECT 'WNBA', MIN(season)::text, MAX(season)::text, count(*) FROM wnba_games
UNION ALL SELECT 'NFL', MIN(season)::text, MAX(season)::text, count(*) FROM nfl_games;
SELECT g.season, g.season_type, count(*) AS played_rows,
  count(*) FILTER (WHERE p.points IS NOT NULL AND p.fg_attempted IS NOT NULL AND p.ft_attempted IS NOT NULL) AS ts_complete,
  count(*) FILTER (WHERE p.fg_made IS NOT NULL AND p.three_made IS NOT NULL AND p.fg_attempted IS NOT NULL) AS efg_complete,
  count(*) FILTER (WHERE p.three_attempted IS NOT NULL AND p.fg_attempted IS NOT NULL) AS three_rate_complete,
  count(*) FILTER (WHERE p.ft_attempted IS NOT NULL AND p.fg_attempted IS NOT NULL) AS ft_rate_complete,
  count(*) FILTER (WHERE p.assists IS NOT NULL AND p.turnovers IS NOT NULL) AS ast_to_complete,
  count(*) FILTER (WHERE p.ft_attempted IS NOT NULL AND p.fg_attempted IS NOT NULL AND p.turnovers IS NOT NULL) AS tov_complete,
  count(*) FILTER (WHERE p.points IS NOT NULL AND p.minutes > 0) AS pts36_complete,
  count(*) FILTER (WHERE p.rebounds IS NOT NULL AND p.minutes > 0) AS reb36_complete
FROM nba_player_games p JOIN nba_games g USING(game_id)
WHERE p.played IS TRUE GROUP BY g.season,g.season_type ORDER BY g.season,g.season_type;
SELECT g.season,g.season_type,count(*) AS team_rows,
  count(*) FILTER (WHERE t.points IS NOT NULL AND t.fg_attempted IS NOT NULL AND t.ft_attempted IS NOT NULL) AS ts_complete,
  count(*) FILTER (WHERE t.fg_made IS NOT NULL AND t.three_made IS NOT NULL AND t.fg_attempted IS NOT NULL) AS efg_complete,
  count(*) FILTER (WHERE t.three_attempted IS NOT NULL AND t.fg_attempted IS NOT NULL) AS three_rate_complete,
  count(*) FILTER (WHERE t.ft_attempted IS NOT NULL AND t.fg_attempted IS NOT NULL) AS ft_rate_complete,
  count(*) FILTER (WHERE t.assists IS NOT NULL AND t.turnovers IS NOT NULL) AS ast_to_complete,
  count(*) FILTER (WHERE t.ft_attempted IS NOT NULL AND t.fg_attempted IS NOT NULL AND t.turnovers IS NOT NULL) AS tov_complete
FROM nba_team_games t JOIN nba_games g USING(game_id)
GROUP BY g.season,g.season_type ORDER BY g.season,g.season_type;
COMMIT;
