-- One curated, versioned value per metric/player/season/stage.
-- Additive only; import explicitly after validating source permissions and coverage.
CREATE TABLE IF NOT EXISTS season_player_impact (
  league text NOT NULL CHECK (league IN ('NBA','WNBA')),
  player_id bigint NOT NULL CHECK (player_id>0),
  season integer NOT NULL CHECK (season BETWEEN 1946 AND 2100),
  stage text NOT NULL CHECK (stage IN ('Regular Season','Playoffs','Combined')),
  metric text NOT NULL CHECK (metric IN ('PER','OWS','DWS','WS','WS/48','WS/40','BPM','OBPM','DBPM','VORP','RAPM','O-RAPM','D-RAPM','LEBRON','O-LEBRON','D-LEBRON','EPM','DPM','OpenRAPM','OpenRAPM-O','OpenRAPM-D')),
  value numeric NOT NULL CHECK (value NOT IN ('NaN'::numeric,'Infinity'::numeric,'-Infinity'::numeric)),
  games_played integer NOT NULL CHECK (games_played>0),
  source_url text NOT NULL CHECK (source_url LIKE 'https://%'),
  model_version text NOT NULL CHECK (length(trim(model_version))>0),
  imported_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (league,player_id,season,stage,metric)
);
