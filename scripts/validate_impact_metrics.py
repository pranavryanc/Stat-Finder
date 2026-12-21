"""Validate an authorized, normalized season-metric export; never access a DB."""
import argparse
import csv
from decimal import Decimal, InvalidOperation
from urllib.parse import urlparse

METRICS = {"PER", "OWS", "DWS", "WS", "WS/48", "RAPM", "LEBRON"}
FIELDS = {"league", "player_id", "season", "stage", "metric", "value", "source_url", "model_version"}

def validate(path):
    seen = set()
    counts = {}
    with open(path, newline="", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        if set(reader.fieldnames or []) != FIELDS or len(reader.fieldnames or []) != len(FIELDS):
            raise ValueError("Expected columns: " + ", ".join(sorted(FIELDS)))
        for line, row in enumerate(reader, 2):
            if None in row or any(v is None or not v.strip() for v in row.values()):
                raise ValueError(f"Line {line}: missing or extra field")
            league, season, stage, metric = (row[k].strip() for k in ("league", "season", "stage", "metric"))
            if league not in {"NBA", "WNBA"} or len(season)!=4 or not season.isascii() or not season.isdigit() or not (1946 if league=="NBA" else 1997)<=int(season)<=2100:
                raise ValueError(f"Line {line}: invalid league or season start year")
            if stage not in {"Regular Season", "Playoffs"} or metric not in METRICS:
                raise ValueError(f"Line {line}: unsupported stage or metric")
            if not row["player_id"].strip().isascii() or not row["player_id"].strip().isdigit() or int(row["player_id"])<=0:
                raise ValueError(f"Line {line}: expected mapped internal numeric player ID")
            url = urlparse(row["source_url"].strip())
            if url.scheme!="https" or not url.hostname or url.username or url.password:
                raise ValueError(f"Line {line}: source must be a public HTTPS provenance URL")
            try:
                value=Decimal(row["value"])
                if not value.is_finite():
                    raise InvalidOperation
            except InvalidOperation:
                raise ValueError(f"Line {line}: non-finite or invalid metric value") from None
            key=(league,int(season),stage,int(row["player_id"]),metric,url.hostname,row["model_version"].strip())
            if key in seen:
                raise ValueError(f"Line {line}: duplicate source/version/player/season metric")
            seen.add(key)
            counts[(league,metric)] = counts.get((league,metric),0)+1
    if not seen:
        raise ValueError("No metric values supplied")
    return counts

if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv")
    args=parser.parse_args()
    try:
        for (league,metric),count in sorted(validate(args.csv).items()):
            print(f"{league} {metric}: {count} validated rows")
    except (ValueError,OSError,csv.Error) as error:
        parser.exit(1,f"Validation failed: {error}\n")
    print("Dry run only. Source permission, ID mapping, coverage and formula accuracy still require verification.")
