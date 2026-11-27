# coral404-apology

[![make.fun](https://make.fun/badge.svg)](https://make.fun)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

The apology a database engineer writes after deleting half of production, generated from
the incident itself.

Entry for **The Production Database Apology** on [make.fun](https://make.fun).

## What it does

`main.ts` holds one `Incident`: the statement that was typed, the one that should have
been typed, how many rows went through it, how many a backup could return, and how long
the restore took. From that it computes:

- `regretScoreOf()` — 0 to 100, from the share of rows the backup cannot return, the
  minutes of downtime (half an hour already counts as the full share), and how stale the
  backup was;
- `rowsLost()` — the number of rows that are simply gone;
- `apology()` — the apology itself, one paragraph per promise, in the order the reader
  needs them: damage, cause, cost, blame, what changes today;
- `postMortem()` — the same thing as an incident document with a diff.

Nothing is fetched and nothing is random: the same incident always prints the same
apology.

## Run

```sh
node main.ts
```

It prints the post-mortem and writes `out/apology.md`.

## License

MIT — see [LICENSE](LICENSE).
