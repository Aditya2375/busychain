"""Save a dated options-chain snapshot and the numbers the page needs.

python3 snapshot.py

Source: Cboe delayed quotes (the JSON behind cboe.com quote pages). Quotes are
delayed about 15 minutes and open interest is the prior day's figure, so the page
states the capture time. Run it once a day to build a skew history.
"""
import json
import re
import sys
import time
import urllib.request
from datetime import date, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "docs" / "data"
SYMBOLS = ["SPY", "QQQ", "IWM", "AAPL", "MSFT", "NVDA", "TSLA", "AMZN", "META", "AMD"]
URL = "https://cdn-api.cboe.com/api/global/delayed_quotes/options/{}.json"
OCC = re.compile(r"^(.+?)(\d{6})([CP])(\d{8})$")
MAX_DTE, BAND = 120, 0.25         # keep expiries within 120 days and strikes within 25% of spot
MAX_REL_SPREAD = 0.5              # quote wider than 50% of its mid is "unusably wide"


def fetch(sym):
    req = urllib.request.Request(URL.format(sym), headers={"User-Agent": "Mozilla/5.0", "Referer": "https://www.cboe.com/", "Accept": "application/json"})
    return json.load(urllib.request.urlopen(req, timeout=60))


def parse(raw, asof):
    d = raw["data"]
    spot = d["current_price"]
    out = []
    for o in d["options"]:
        m = OCC.match(o["option"])
        if not m:
            continue
        exp = datetime.strptime(m.group(2), "%y%m%d").date()
        dte = (exp - asof).days
        k = int(m.group(4)) / 1000
        if dte < 0 or dte > MAX_DTE or abs(k / spot - 1) > BAND:
            continue
        if not (o["volume"] or o["open_interest"]):
            continue
        out.append({"e": str(exp), "t": m.group(3), "k": k, "b": o["bid"], "a": o["ask"], "iv": round(o["iv"], 4),
                    "v": int(o["volume"]), "oi": int(o["open_interest"]), "l": o["last_trade_price"], "lt": (o["last_trade_time"] or "1970-01-01")[:10]})
    return spot, out


def usable(c, asof):
    """A quote we are willing to take implied volatility from."""
    if not c["iv"] or c["b"] <= 0 or c["a"] <= 0 or c["a"] < c["b"]:
        return False
    mid = (c["a"] + c["b"]) / 2
    if (c["a"] - c["b"]) / mid > MAX_REL_SPREAD:
        return False
    return (asof - date.fromisoformat(c["lt"])).days <= 5   # stale last trade


def skew(contracts, spot, exp, asof):
    """Put nearest 95% of spot minus call nearest 105%, same expiry, in IV percentage points."""
    cs = [c for c in contracts if c["e"] == exp and usable(c, asof)]
    ps = [c for c in cs if c["t"] == "P"]
    cl = [c for c in cs if c["t"] == "C"]
    if not ps or not cl:
        return None
    p = min(ps, key=lambda c: abs(c["k"] - 0.95 * spot))
    c = min(cl, key=lambda c: abs(c["k"] - 1.05 * spot))
    if abs(p["k"] / spot - 0.95) > 0.04 or abs(c["k"] / spot - 1.05) > 0.04:
        return None            # no strike close enough to the target moneyness
    return {"put_k": p["k"], "call_k": c["k"], "put_iv": p["iv"], "call_iv": c["iv"], "skew_pp": round((p["iv"] - c["iv"]) * 100, 2)}


def main():
    DATA.mkdir(parents=True, exist_ok=True)
    snap, hist_new, stamp = {}, {}, None
    for s in SYMBOLS:
        try:
            raw = fetch(s)
        except Exception as e:
            print("skip", s, e, file=sys.stderr)
            continue
        stamp = raw.get("timestamp", stamp)
        asof = date.fromisoformat(raw["data"]["last_trade_time"][:10])
        spot, cs = parse(raw, asof)
        exps = sorted({c["e"] for c in cs})
        sk = {e: skew(cs, spot, e, asof) for e in exps}
        snap[s] = {"spot": spot, "asof": str(asof), "iv30": raw["data"].get("iv30"), "contracts": cs, "skew": {e: v for e, v in sk.items() if v}}
        hist_new[s] = {e: v["skew_pp"] for e, v in sk.items() if v}
        print(s, spot, len(cs), "contracts", len(hist_new[s]), "expiries with skew")
        time.sleep(0.4)
    if not snap:
        sys.exit("no data fetched")
    day = max(v["asof"] for v in snap.values())
    meta = {"captured": stamp, "session": day, "thresholds": {"min_volume": 100, "min_ratio": 2.0, "skew_put": 0.95, "skew_call": 1.05, "max_rel_spread": MAX_REL_SPREAD}}
    (DATA / "chain-latest.json").write_text(json.dumps({"meta": meta, "symbols": snap}, separators=(",", ":")))
    hp = DATA / "skew-history.json"
    hist = json.loads(hp.read_text()) if hp.exists() else {}
    hist[day] = {"captured": stamp, "skew": hist_new}      # same session overwrites itself
    hp.write_text(json.dumps(dict(sorted(hist.items())), separators=(",", ":")))
    print("session", day, "captured", stamp)


if __name__ == "__main__":
    main()
