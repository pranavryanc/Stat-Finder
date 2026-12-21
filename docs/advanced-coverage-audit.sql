-- Read-only inventory and registry input completeness by season and stage.

-- Component presence is not proof of accuracy (historical zero sentinels may exist).

BEGIN READ ONLY;

SELECT 'NBA' AS league, MIN(season)::text AS first_season, MAX(season)::text AS latest_season, count(*) AS games FROM nba_games
UNION ALL SELECT 'WNBA', MIN(season)::text, MAX(season)::text, count(*) FROM wnba_games
UNION ALL SELECT 'NFL', MIN(season)::text, MAX(season)::text, count(*) FROM nfl_games;

SELECT 'NBA' AS league, 'Player' AS entity, g.season,g.season_type,count(*) AS rows,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1946 AND s.points IS NOT NULL AND s.fg_attempted IS NOT NULL AND s.ft_attempted IS NOT NULL) AS trueshootingpct_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1946 AND s.points IS NOT NULL AND s.fg_attempted IS NOT NULL AND s.ft_attempted IS NOT NULL AND (2 * s.fg_attempted::numeric + 0.88 * s.ft_attempted::numeric) <> 0) AS trueshootingpct_defined,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1979 AND s.fg_made IS NOT NULL AND s.three_made IS NOT NULL AND s.fg_attempted IS NOT NULL) AS effectivefieldgoalpct_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1979 AND s.fg_made IS NOT NULL AND s.three_made IS NOT NULL AND s.fg_attempted IS NOT NULL AND (1 * s.fg_attempted::numeric) <> 0) AS effectivefieldgoalpct_defined,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1979 AND s.three_attempted IS NOT NULL AND s.fg_attempted IS NOT NULL) AS threepointattemptrate_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1979 AND s.three_attempted IS NOT NULL AND s.fg_attempted IS NOT NULL AND (1 * s.fg_attempted::numeric) <> 0) AS threepointattemptrate_defined,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1946 AND s.ft_attempted IS NOT NULL AND s.fg_attempted IS NOT NULL) AS freethrowattemptrate_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1946 AND s.ft_attempted IS NOT NULL AND s.fg_attempted IS NOT NULL AND (1 * s.fg_attempted::numeric) <> 0) AS freethrowattemptrate_defined,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1977 AND s.assists IS NOT NULL AND s.turnovers IS NOT NULL) AS assistturnoverratio_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1977 AND s.assists IS NOT NULL AND s.turnovers IS NOT NULL AND (1 * s.turnovers::numeric) <> 0) AS assistturnoverratio_defined,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1977 AND s.turnovers IS NOT NULL AND s.fg_attempted IS NOT NULL AND s.ft_attempted IS NOT NULL) AS turnoverpct_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1977 AND s.turnovers IS NOT NULL AND s.fg_attempted IS NOT NULL AND s.ft_attempted IS NOT NULL AND (1 * s.fg_attempted::numeric + 0.44 * s.ft_attempted::numeric + 1 * s.turnovers::numeric) <> 0) AS turnoverpct_defined,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1951 AND s.points IS NOT NULL AND s.minutes IS NOT NULL) AS pointsper36_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1951 AND s.points IS NOT NULL AND s.minutes IS NOT NULL AND (1 * s.minutes::numeric) <> 0) AS pointsper36_defined,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1951 AND s.rebounds IS NOT NULL AND s.minutes IS NOT NULL) AS reboundsper36_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1951 AND s.rebounds IS NOT NULL AND s.minutes IS NOT NULL AND (1 * s.minutes::numeric) <> 0) AS reboundsper36_defined,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1951 AND s.assists IS NOT NULL AND s.minutes IS NOT NULL) AS assistsper36_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1951 AND s.assists IS NOT NULL AND s.minutes IS NOT NULL AND (1 * s.minutes::numeric) <> 0) AS assistsper36_defined,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1973 AND s.steals IS NOT NULL AND s.minutes IS NOT NULL) AS stealsper36_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1973 AND s.steals IS NOT NULL AND s.minutes IS NOT NULL AND (1 * s.minutes::numeric) <> 0) AS stealsper36_defined,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1973 AND s.blocks IS NOT NULL AND s.minutes IS NOT NULL) AS blocksper36_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1973 AND s.blocks IS NOT NULL AND s.minutes IS NOT NULL AND (1 * s.minutes::numeric) <> 0) AS blocksper36_defined,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1977 AND s.turnovers IS NOT NULL AND s.minutes IS NOT NULL) AS turnoversper36_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1977 AND s.turnovers IS NOT NULL AND s.minutes IS NOT NULL AND (1 * s.minutes::numeric) <> 0) AS turnoversper36_defined
FROM nba_player_games s JOIN nba_games g USING(game_id)
WHERE s.played IS TRUE
GROUP BY g.season,g.season_type ORDER BY g.season,g.season_type;

SELECT 'NBA' AS league, 'Team' AS entity, g.season,g.season_type,count(*) AS rows,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1982 AND s.points IS NOT NULL AND s.fg_attempted IS NOT NULL AND s.ft_attempted IS NOT NULL) AS trueshootingpct_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1982 AND s.points IS NOT NULL AND s.fg_attempted IS NOT NULL AND s.ft_attempted IS NOT NULL AND (2 * s.fg_attempted::numeric + 0.88 * s.ft_attempted::numeric) <> 0) AS trueshootingpct_defined,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1982 AND s.fg_made IS NOT NULL AND s.three_made IS NOT NULL AND s.fg_attempted IS NOT NULL) AS effectivefieldgoalpct_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1982 AND s.fg_made IS NOT NULL AND s.three_made IS NOT NULL AND s.fg_attempted IS NOT NULL AND (1 * s.fg_attempted::numeric) <> 0) AS effectivefieldgoalpct_defined,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1985 AND s.three_attempted IS NOT NULL AND s.fg_attempted IS NOT NULL) AS threepointattemptrate_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1985 AND s.three_attempted IS NOT NULL AND s.fg_attempted IS NOT NULL AND (1 * s.fg_attempted::numeric) <> 0) AS threepointattemptrate_defined,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1982 AND s.ft_attempted IS NOT NULL AND s.fg_attempted IS NOT NULL) AS freethrowattemptrate_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1982 AND s.ft_attempted IS NOT NULL AND s.fg_attempted IS NOT NULL AND (1 * s.fg_attempted::numeric) <> 0) AS freethrowattemptrate_defined,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1985 AND s.assists IS NOT NULL AND s.turnovers IS NOT NULL) AS assistturnoverratio_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1985 AND s.assists IS NOT NULL AND s.turnovers IS NOT NULL AND (1 * s.turnovers::numeric) <> 0) AS assistturnoverratio_defined,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1985 AND s.turnovers IS NOT NULL AND s.fg_attempted IS NOT NULL AND s.ft_attempted IS NOT NULL) AS turnoverpct_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1985 AND s.turnovers IS NOT NULL AND s.fg_attempted IS NOT NULL AND s.ft_attempted IS NOT NULL AND (1 * s.fg_attempted::numeric + 0.44 * s.ft_attempted::numeric + 1 * s.turnovers::numeric) <> 0) AS turnoverpct_defined
FROM nba_team_games s JOIN nba_games g USING(game_id)
GROUP BY g.season,g.season_type ORDER BY g.season,g.season_type;

SELECT 'WNBA' AS league, 'Player' AS entity, g.season,g.season_type,count(*) AS rows,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.points IS NOT NULL AND s.fg_attempted IS NOT NULL AND s.ft_attempted IS NOT NULL) AS trueshootingpct_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.points IS NOT NULL AND s.fg_attempted IS NOT NULL AND s.ft_attempted IS NOT NULL AND (2 * s.fg_attempted::numeric + 0.88 * s.ft_attempted::numeric) <> 0) AS trueshootingpct_defined,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.fg_made IS NOT NULL AND s.three_made IS NOT NULL AND s.fg_attempted IS NOT NULL) AS effectivefieldgoalpct_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.fg_made IS NOT NULL AND s.three_made IS NOT NULL AND s.fg_attempted IS NOT NULL AND (1 * s.fg_attempted::numeric) <> 0) AS effectivefieldgoalpct_defined,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.three_attempted IS NOT NULL AND s.fg_attempted IS NOT NULL) AS threepointattemptrate_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.three_attempted IS NOT NULL AND s.fg_attempted IS NOT NULL AND (1 * s.fg_attempted::numeric) <> 0) AS threepointattemptrate_defined,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.ft_attempted IS NOT NULL AND s.fg_attempted IS NOT NULL) AS freethrowattemptrate_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.ft_attempted IS NOT NULL AND s.fg_attempted IS NOT NULL AND (1 * s.fg_attempted::numeric) <> 0) AS freethrowattemptrate_defined,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.assists IS NOT NULL AND s.turnovers IS NOT NULL) AS assistturnoverratio_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.assists IS NOT NULL AND s.turnovers IS NOT NULL AND (1 * s.turnovers::numeric) <> 0) AS assistturnoverratio_defined,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.turnovers IS NOT NULL AND s.fg_attempted IS NOT NULL AND s.ft_attempted IS NOT NULL) AS turnoverpct_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.turnovers IS NOT NULL AND s.fg_attempted IS NOT NULL AND s.ft_attempted IS NOT NULL AND (1 * s.fg_attempted::numeric + 0.44 * s.ft_attempted::numeric + 1 * s.turnovers::numeric) <> 0) AS turnoverpct_defined,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.points IS NOT NULL AND s.minutes IS NOT NULL) AS pointsper40_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.points IS NOT NULL AND s.minutes IS NOT NULL AND (1 * s.minutes::numeric) <> 0) AS pointsper40_defined,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.rebounds IS NOT NULL AND s.minutes IS NOT NULL) AS reboundsper40_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.rebounds IS NOT NULL AND s.minutes IS NOT NULL AND (1 * s.minutes::numeric) <> 0) AS reboundsper40_defined,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.assists IS NOT NULL AND s.minutes IS NOT NULL) AS assistsper40_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.assists IS NOT NULL AND s.minutes IS NOT NULL AND (1 * s.minutes::numeric) <> 0) AS assistsper40_defined,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.steals IS NOT NULL AND s.minutes IS NOT NULL) AS stealsper40_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.steals IS NOT NULL AND s.minutes IS NOT NULL AND (1 * s.minutes::numeric) <> 0) AS stealsper40_defined,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.blocks IS NOT NULL AND s.minutes IS NOT NULL) AS blocksper40_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.blocks IS NOT NULL AND s.minutes IS NOT NULL AND (1 * s.minutes::numeric) <> 0) AS blocksper40_defined,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.turnovers IS NOT NULL AND s.minutes IS NOT NULL) AS turnoversper40_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.turnovers IS NOT NULL AND s.minutes IS NOT NULL AND (1 * s.minutes::numeric) <> 0) AS turnoversper40_defined
FROM wnba_player_games s JOIN wnba_games g USING(game_id)
WHERE s.played IS TRUE
GROUP BY g.season,g.season_type ORDER BY g.season,g.season_type;

SELECT 'WNBA' AS league, 'Team' AS entity, g.season,g.season_type,count(*) AS rows,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.points IS NOT NULL AND s.fg_attempted IS NOT NULL AND s.ft_attempted IS NOT NULL) AS trueshootingpct_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.points IS NOT NULL AND s.fg_attempted IS NOT NULL AND s.ft_attempted IS NOT NULL AND (2 * s.fg_attempted::numeric + 0.88 * s.ft_attempted::numeric) <> 0) AS trueshootingpct_defined,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.fg_made IS NOT NULL AND s.three_made IS NOT NULL AND s.fg_attempted IS NOT NULL) AS effectivefieldgoalpct_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.fg_made IS NOT NULL AND s.three_made IS NOT NULL AND s.fg_attempted IS NOT NULL AND (1 * s.fg_attempted::numeric) <> 0) AS effectivefieldgoalpct_defined,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.three_attempted IS NOT NULL AND s.fg_attempted IS NOT NULL) AS threepointattemptrate_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.three_attempted IS NOT NULL AND s.fg_attempted IS NOT NULL AND (1 * s.fg_attempted::numeric) <> 0) AS threepointattemptrate_defined,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.ft_attempted IS NOT NULL AND s.fg_attempted IS NOT NULL) AS freethrowattemptrate_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.ft_attempted IS NOT NULL AND s.fg_attempted IS NOT NULL AND (1 * s.fg_attempted::numeric) <> 0) AS freethrowattemptrate_defined,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.assists IS NOT NULL AND s.turnovers IS NOT NULL) AS assistturnoverratio_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.assists IS NOT NULL AND s.turnovers IS NOT NULL AND (1 * s.turnovers::numeric) <> 0) AS assistturnoverratio_defined,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.turnovers IS NOT NULL AND s.fg_attempted IS NOT NULL AND s.ft_attempted IS NOT NULL) AS turnoverpct_complete,
  count(*) FILTER (WHERE substring(g.season,1,4)::int >= 1997 AND s.turnovers IS NOT NULL AND s.fg_attempted IS NOT NULL AND s.ft_attempted IS NOT NULL AND (1 * s.fg_attempted::numeric + 0.44 * s.ft_attempted::numeric + 1 * s.turnovers::numeric) <> 0) AS turnoverpct_defined
FROM wnba_team_games s JOIN wnba_games g USING(game_id)
GROUP BY g.season,g.season_type ORDER BY g.season,g.season_type;

SELECT 'NFL' AS league, 'Player' AS entity, g.season,g.season_type,count(*) AS rows,
  count(*) FILTER (WHERE g.season >= 1999 AND s.passing_yards IS NOT NULL AND s.passing_attempts IS NOT NULL) AS passingyardsperattempt_complete,
  count(*) FILTER (WHERE g.season >= 1999 AND s.passing_yards IS NOT NULL AND s.passing_attempts IS NOT NULL AND (1 * s.passing_attempts::numeric) <> 0) AS passingyardsperattempt_defined,
  count(*) FILTER (WHERE g.season >= 1999 AND s.passing_touchdowns IS NOT NULL AND s.passing_attempts IS NOT NULL) AS passingtouchdownrate_complete,
  count(*) FILTER (WHERE g.season >= 1999 AND s.passing_touchdowns IS NOT NULL AND s.passing_attempts IS NOT NULL AND (1 * s.passing_attempts::numeric) <> 0) AS passingtouchdownrate_defined,
  count(*) FILTER (WHERE g.season >= 1999 AND s.passing_interceptions IS NOT NULL AND s.passing_attempts IS NOT NULL) AS passinginterceptionrate_complete,
  count(*) FILTER (WHERE g.season >= 1999 AND s.passing_interceptions IS NOT NULL AND s.passing_attempts IS NOT NULL AND (1 * s.passing_attempts::numeric) <> 0) AS passinginterceptionrate_defined,
  count(*) FILTER (WHERE g.season >= 1999 AND s.passing_yards IS NOT NULL AND s.passing_touchdowns IS NOT NULL AND s.passing_interceptions IS NOT NULL AND s.passing_attempts IS NOT NULL) AS adjustedpassingyardsperattempt_complete,
  count(*) FILTER (WHERE g.season >= 1999 AND s.passing_yards IS NOT NULL AND s.passing_touchdowns IS NOT NULL AND s.passing_interceptions IS NOT NULL AND s.passing_attempts IS NOT NULL AND (1 * s.passing_attempts::numeric) <> 0) AS adjustedpassingyardsperattempt_defined,
  count(*) FILTER (WHERE g.season >= 1999 AND s.receptions IS NOT NULL AND s.targets IS NOT NULL) AS catchrate_complete,
  count(*) FILTER (WHERE g.season >= 1999 AND s.receptions IS NOT NULL AND s.targets IS NOT NULL AND (1 * s.targets::numeric) <> 0) AS catchrate_defined,
  count(*) FILTER (WHERE g.season >= 1999 AND s.receiving_yards IS NOT NULL AND s.targets IS NOT NULL) AS receivingyardspertarget_complete,
  count(*) FILTER (WHERE g.season >= 1999 AND s.receiving_yards IS NOT NULL AND s.targets IS NOT NULL AND (1 * s.targets::numeric) <> 0) AS receivingyardspertarget_defined
FROM nfl_player_games s JOIN nfl_games g USING(game_id)
GROUP BY g.season,g.season_type ORDER BY g.season,g.season_type;

SELECT 'NFL' AS league, 'Team' AS entity, g.season,g.season_type,count(*) AS rows,
  count(*) FILTER (WHERE g.season >= 1999 AND s.passing_yards IS NOT NULL AND s.passing_attempts IS NOT NULL) AS passingyardsperattempt_complete,
  count(*) FILTER (WHERE g.season >= 1999 AND s.passing_yards IS NOT NULL AND s.passing_attempts IS NOT NULL AND (1 * s.passing_attempts::numeric) <> 0) AS passingyardsperattempt_defined,
  count(*) FILTER (WHERE g.season >= 1999 AND s.passing_touchdowns IS NOT NULL AND s.passing_attempts IS NOT NULL) AS passingtouchdownrate_complete,
  count(*) FILTER (WHERE g.season >= 1999 AND s.passing_touchdowns IS NOT NULL AND s.passing_attempts IS NOT NULL AND (1 * s.passing_attempts::numeric) <> 0) AS passingtouchdownrate_defined,
  count(*) FILTER (WHERE g.season >= 1999 AND s.interceptions_thrown IS NOT NULL AND s.passing_attempts IS NOT NULL) AS passinginterceptionrate_complete,
  count(*) FILTER (WHERE g.season >= 1999 AND s.interceptions_thrown IS NOT NULL AND s.passing_attempts IS NOT NULL AND (1 * s.passing_attempts::numeric) <> 0) AS passinginterceptionrate_defined,
  count(*) FILTER (WHERE g.season >= 1999 AND s.rushing_yards IS NOT NULL AND s.rushing_attempts IS NOT NULL) AS teamrushingyardsperattempt_complete,
  count(*) FILTER (WHERE g.season >= 1999 AND s.rushing_yards IS NOT NULL AND s.rushing_attempts IS NOT NULL AND (1 * s.rushing_attempts::numeric) <> 0) AS teamrushingyardsperattempt_defined
FROM nfl_team_games s JOIN nfl_games g USING(game_id)
GROUP BY g.season,g.season_type ORDER BY g.season,g.season_type;

ROLLBACK;
