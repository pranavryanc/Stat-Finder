import sys
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from calculate_per import calculate, KEYS
from calculate_rapm import fit
from import_season_impact import validate, FIELDS
from nfl_advanced_components import advanced_components

class ImpactTests(unittest.TestCase):
    def test_per_normalizes_minutes_weighted_mean_to_fifteen(self):
        a=dict(zip(KEYS,[100,40,80,10,10,15,10,40,20,6,4,12,20]))
        t=dict(a,minutes=240,team_id=1,pace=95)
        p1=dict({k:v*.6 for k,v in a.items()},minutes=120,player_id=1,team_id=1)
        p2=dict({k:v*.4 for k,v in a.items()},minutes=120,player_id=2,team_id=1)
        values=calculate([t],[p1,p2])
        self.assertAlmostEqual((values[1]+values[2])/2,15)
        self.assertGreater(values[1],values[2])
        with self.assertRaises(ValueError):calculate([t],[p1])
    def test_rapm_sign_and_completeness(self):
        rows=[dict(game_id='g',offense_ids='1 2 3 4 5',defense_ids='6 7 8 9 10',possessions=100,points=120),
              dict(game_id='g',offense_ids='6 7 8 9 10',defense_ids='1 2 3 4 5',possessions=100,points=80)]
        values=fit(rows,100,1)
        self.assertGreater(values[1][0],0)
        self.assertLess(values[6][0],0)
        self.assertAlmostEqual(values[1][0],values[1][1]+values[1][2])
        with self.assertRaises(ValueError):fit(rows,100,2)
    def test_source_validation(self):
        row=dict(zip(FIELDS,('NBA',1,2023,'Regular Season','PER',21,2,'https://example.com','test')))
        self.assertEqual(len(validate([row])),1)
        with self.assertRaises(ValueError):validate([row,row])
        with self.assertRaises(ValueError):validate([dict(row,value='NaN')])
    def test_missing_nfl_fields_preserved(self):
        v=advanced_components({'sack_yards_lost':-12,'passing_epa':-3,'rushing_epa':float('nan')})
        self.assertEqual(v[:3],(12.,-3.,None))

if __name__=='__main__': unittest.main()
