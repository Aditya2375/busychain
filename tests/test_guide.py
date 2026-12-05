import sys, unittest
from datetime import date
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "pipeline"))
import snapshot as s

class T(unittest.TestCase):
    def test_ratio(self):
        self.assertEqual(600 / 200, 3.0)          # guide hand-check
    def test_skew_pp(self):
        a = date(2026, 12, 4)
        mk = lambda t, k, iv: {"e": "2026-12-18", "t": t, "k": k, "iv": iv, "b": 1.0, "a": 1.1, "lt": "2026-12-04"}
        r = s.skew([mk("P", 95, .28), mk("C", 105, .23)], 100, "2026-12-18", a)
        self.assertEqual(r["skew_pp"], 5.0)       # 28% minus 23% = +5pp
    def test_wide_quote_rejected(self):
        c = {"iv": .3, "b": .1, "a": .5, "lt": "2026-12-04"}
        self.assertFalse(s.usable(c, date(2026, 12, 4)))
    def test_stale_rejected(self):
        c = {"iv": .3, "b": 1, "a": 1.1, "lt": "2026-11-20"}
        self.assertFalse(s.usable(c, date(2026, 12, 4)))
    def test_no_strike_near_target(self):
        a = date(2026, 12, 4)
        mk = lambda t, k, iv: {"e": "2026-12-18", "t": t, "k": k, "iv": iv, "b": 1.0, "a": 1.1, "lt": "2026-12-04"}
        self.assertIsNone(s.skew([mk("P", 80, .3), mk("C", 105, .2)], 100, "2026-12-18", a))
if __name__ == "__main__": unittest.main()
