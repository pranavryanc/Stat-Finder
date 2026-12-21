"""Normalize nflverse weekly components without filling unavailable values."""
import math

FIELDS = ('sack_yards_lost','passing_epa','rushing_epa','receiving_epa','passing_air_yards','receiving_air_yards','receiving_yards_after_catch','passing_first_downs','rushing_first_downs','receiving_first_downs',)

def advanced_components(row):
    values=[]
    for field in FIELDS:
        raw=row.get(field)
        try:
            value=float(raw)
        except (TypeError,ValueError):
            value=None
        if value is not None and not math.isfinite(value):
            value=None
        if field=='sack_yards_lost' and value is not None:
            value=abs(value)  # normalize signed sack yardage to loss magnitude
        values.append(value)
    return tuple(values)
