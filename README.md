# Busychain

**Live: https://aditya2375.github.io/busychain/**

Which options contracts got busy, and how lopsided is put pricing against call pricing? One snapshot of Cboe delayed quotes for 10 liquid symbols.

- **Busy:** volume divided by open interest per contract. Defaults: volume >= 100, ratio > 2 (sliders on the page). Zero open interest is excluded.
- **Skew:** for one expiry, put IV at the strike nearest 95% of spot minus call IV nearest 105%, in percentage points. Quotes with no bid, a crossed market, a spread over 50% of mid, or a last trade older than 5 days are dropped. No strike within 4 points of target means no number.
- Heat maps (strike by expiry) for calls and puts, a smile, a term view and a history that grows daily.

## Limits
A snapshot cannot tell aggressive buyers from sellers, opening from closing, or one spread from many bets. Quotes are delayed and open interest is the prior day's.

## Data
Cboe delayed quotes (cdn-api.cboe.com). Respect Cboe's terms if you re-run. Only filtered contracts and derived numbers are stored. A daily GitHub Action appends history; it tolerates Cboe blocking CI runners.

Run: `python3 pipeline/snapshot.py`, tests: `python3 -m unittest discover tests`. Static site in `docs/`. Not investment advice. MIT OR Apache-2.0.
