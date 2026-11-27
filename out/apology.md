# Incident post-mortem — prod-billing.invoices

- notified at: 2026-11-27T09:14:00Z
- severity: sev1
- statement: DELETE FROM invoices WHERE status = 'draft'
- safer statement: DELETE FROM invoices WHERE status = 'draft' AND id = $1
- rows affected: 184392
- rows restored: 181004
- rows lost: 3388
- minutes to restore: 41
- regret score: 35/100

## Diff
```diff
- DELETE FROM invoices WHERE status = 'draft'
+ DELETE FROM invoices WHERE status = 'draft' AND id = $1
```

## Apology

Hi everyone,
I deleted 184,392 invoices from prod-billing.invoices, and the backup gives back all but 3,388. It took 41 minutes to bring the primary back from a 6.5-hour-old backup, and I did not wait to be asked to say so.
What I typed was `DELETE FROM invoices WHERE status = 'draft'`. What I should have typed was `DELETE FROM invoices WHERE status = 'draft' AND id = $1`: the same intent, bounded by a key, and it would have touched one row instead of the table.
What this cost: 184,392 rows went through the statement, 181,004 came back from the backup, and 3,388 are gone. Those are the numbers I will be answering for, not an average of them.
My regret score for this one is 35 out of 100 — a whole table, during business hours, with customers watching. I am writing it down here so that the next person who reads this apology can compare.
Blame: me. The query was mine, the review was mine to ask for, and the runbook step I skipped was the one that says `BEGIN` first.
What changes today, before I touch anything else:
  1. Every destructive statement on prod-billing runs inside a transaction with a row count printed before the commit.
  2. Backups are restored into a scratch database once a day, so that the number this apology had to report is the number we already knew.
  3. The review checklist for invoices names this statement, and the next person who writes it reads it first.
I have told the people whose invoices these were, in their own words and with the restore time, and I will tell them again when the missing rows are rebuilt.
I am sorry. Not the incident-report kind of sorry: the kind where the next query I run on production has a `WHERE` clause and a `LIMIT` in it.
