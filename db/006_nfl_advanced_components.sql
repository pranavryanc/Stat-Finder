-- Additive migration. Apply before deploying the new NFL search/ingest code.
-- No existing box score values are changed.
ALTER TABLE nfl_player_games
  ADD COLUMN IF NOT EXISTS sack_yards_lost numeric,
  ADD COLUMN IF NOT EXISTS passing_epa numeric,
  ADD COLUMN IF NOT EXISTS rushing_epa numeric,
  ADD COLUMN IF NOT EXISTS receiving_epa numeric,
  ADD COLUMN IF NOT EXISTS passing_air_yards numeric,
  ADD COLUMN IF NOT EXISTS receiving_air_yards numeric,
  ADD COLUMN IF NOT EXISTS receiving_yards_after_catch numeric,
  ADD COLUMN IF NOT EXISTS passing_first_downs numeric,
  ADD COLUMN IF NOT EXISTS rushing_first_downs numeric,
  ADD COLUMN IF NOT EXISTS receiving_first_downs numeric;
