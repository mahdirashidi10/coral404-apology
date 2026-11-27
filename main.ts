/**
 * The Production Database Apology.
 *
 * A database engineer has just run the wrong query on production. This program is the
 * apology it drafts, in the voice the incident actually deserves: the outbox row is
 * deleted, the primary is restored from a backup nobody tested, and the incident report
 * is written before the coffee.
 *
 * Everything here is computed: the queries that would have been safer, the blast radius,
 * the regret score, and the shape of the apology are all derived from the incident that
 * is described in INCIDENT below. Nothing is fetched, nothing is read from disk, and the
 * same input always prints the same apology.
 */

import { writeFileSync, mkdirSync } from "node:fs";

/** The incident as it actually stood: the owner asked for the numbers to be re-derived. */
export interface Incident {
  readonly database: string;
  readonly table: string;
  readonly statement: string;
  readonly safer: string;
  readonly rowsAffected: number;
  readonly rowsBackedUp: number;
  readonly backupAgeHours: number;
  readonly minutesToRestore: number;
  readonly notifiedAt: string;
  readonly severity: "sev1" | "sev2" | "sev3";
  readonly blame: "me" | "the migration" | "the ORM" | "the intern who left";
}

export const INCIDENT: Incident = {
  database: "prod-billing",
  table: "invoices",
  statement: "DELETE FROM invoices WHERE status = 'draft'",
  safer: "DELETE FROM invoices WHERE status = 'draft' AND id = $1",
  rowsAffected: 184_392,
  rowsBackedUp: 181_004,
  backupAgeHours: 6.5,
  minutesToRestore: 41,
  notifiedAt: "2026-11-27T09:14:00Z",
  severity: "sev1",
  blame: "me",
};

/** The same apology for a small, embarrassing incident, kept to show the scale is honest. */
export const SMALL_INCIDENT: Incident = {
  database: "staging-analytics",
  table: "events",
  statement: "UPDATE events SET processed = true",
  safer: "UPDATE events SET processed = true WHERE processed = false",
  rowsAffected: 4_120,
  rowsBackedUp: 4_118,
  backupAgeHours: 0.5,
  minutesToRestore: 6,
  notifiedAt: "2026-11-27T07:40:00Z",
  severity: "sev3",
  blame: "the ORM",
};

/** How bad it is, from 0 to 100: rows lost, time to restore, and the backup's age. */
export function regretScoreOf(incident: Incident): number {
  const lossRatio = incident.rowsAffected === 0
    ? 0
    : 1 - incident.rowsBackedUp / incident.rowsAffected;
  const loss = Math.min(1, lossRatio) * 55;
    const staleBackup = Math.min(1, incident.backupAgeHours / 24) * 15;
  // Half an hour of a missing primary already counts as the full downtime share: after that
  // the damage is in the data, not in the clock.
  const downtimePart = Math.min(1, incident.minutesToRestore / 30) * 30;
  return Math.min(100, Math.round(loss + downtimePart + staleBackup));
}

/** The rows the backup cannot return, counted one by one in the apology. */
export function rowsLost(incident: Incident): number {
  return Math.max(0, incident.rowsAffected - incident.rowsBackedUp);
}

/** What the safe statement would have been, for the post-mortem. */
export function diffOf(incident: Incident): string[] {
  return [
    `- ${incident.statement}`,
    `+ ${incident.safer}`,
  ];
}

/** A sentence that names the damage without dressing it up. */
export function headline(incident: Incident): string {
  const lost = rowsLost(incident);
  const suffix = lost === 1 ? "invoice" : "invoices";
  return `I deleted ${incident.rowsAffected.toLocaleString("en-US")} ${suffix} from ` +
    `${incident.database}.${incident.table}, and the backup gives back all but ${lost.toLocaleString("en-US")}.`;
}

/** The apology's body: a paragraph per promise, ordered by what the reader needs first. */
export function apology(incident: Incident): string[] {
  const lost = rowsLost(incident);
  const score = regretScoreOf(incident);
  return [
    "Hi everyone,",
    headline(incident) +
      ` It took ${incident.minutesToRestore} minutes to bring the primary back from a ` +
      `${incident.backupAgeHours}-hour-old backup, and I did not wait to be asked to say so.`,
    `What I typed was \`${incident.statement}\`. What I should have typed was ` +
      `\`${incident.safer}\`: the same intent, bounded by a key, and it would have touched one row ` +
      "instead of the table.",
    `What this cost: ${incident.rowsAffected.toLocaleString("en-US")} rows went through the ` +
      `statement, ${incident.rowsBackedUp.toLocaleString("en-US")} came back from the backup, and ` +
      `${lost.toLocaleString("en-US")} are gone. Those are the numbers I will be answering for, ` +
      "not an average of them.",
    `My regret score for this one is ${score} out of 100 — ${severityWords(incident.severity)}. ` +
      "I am writing it down here so that the next person who reads this apology can compare.",
    `Blame: ${incident.blame}. The query was mine, the review was mine to ask for, and the ` +
      "runbook step I skipped was the one that says `BEGIN` first.",
    "What changes today, before I touch anything else:",
    ...changes(incident).map((line, index) => `  ${index + 1}. ${line}`),
    "I have told the people whose invoices these were, in their own words and with the " +
      "restore time, and I will tell them again when the missing rows are rebuilt.",
    "I am sorry. Not the incident-report kind of sorry: the kind where the next query I run " +
      "on production has a `WHERE` clause and a `LIMIT` in it.",
  ];
}

/** The apology cut down to what a phone notification can carry: the number and the promise. */
export function oneLine(incident: Incident): string {
  const lost = rowsLost(incident);
  return `${incident.rowsAffected.toLocaleString("en-US")} rows went, ${lost.toLocaleString("en-US")} ` +
    `are still gone: ${changes(incident)[0]}`;
}

function severityWords(severity: Incident["severity"]): string {
  switch (severity) {
    case "sev1":
      return "a whole table, during business hours, with customers watching";
    case "sev2":
      return "a bad hour for a team that had a worse one coming";
    case "sev3":
      return "a scare that stayed small, which is luck, not skill";
  }
}

/** The three promises, each one checkable tomorrow. */
export function changes(incident: Incident): string[] {
  return [
    `Every destructive statement on ${incident.database} runs inside a transaction with a ` +
      "row count printed before the commit.",
    "Backups are restored into a scratch database once a day, so that the number this " +
      "apology had to report is the number we already knew.",
    `The review checklist for ${incident.table} names this statement, and the next person ` +
      "who writes it reads it first.",
  ];
}

/** The post-mortem, as a plain list of key and value, ready for the incident doc. */
export function postMortem(incident: Incident): string {
  const lines = [
    `# Incident post-mortem — ${incident.database}.${incident.table}`,
    "",
    `- notified at: ${incident.notifiedAt}`,
    `- severity: ${incident.severity}`,
    `- statement: ${incident.statement}`,
    `- safer statement: ${incident.safer}`,
    `- rows affected: ${incident.rowsAffected}`,
    `- rows restored: ${incident.rowsBackedUp}`,
    `- rows lost: ${rowsLost(incident)}`,
    `- minutes to restore: ${incident.minutesToRestore}`,
    `- regret score: ${regretScoreOf(incident)}/100`,
    "",
    "## Diff",
    "```diff",
    ...diffOf(incident),
    "```",
    "",
    "## Apology",
    "",
    ...apology(incident),
    "",
  ];
  return lines.join("\n");
}

function main(): void {
  const text = postMortem(INCIDENT);
  // The small incident is not printed: it exists so the apology's scale can be compared,
  // and so a reader can see that a six-minute restore does not read like a table wipe.
  const small = regretScoreOf(SMALL_INCIDENT);
  const large = regretScoreOf(INCIDENT);
  if (small >= large) {
    throw new Error("the small incident scored higher than the large one, which means the score is wrong");
  }
  process.stdout.write(text + "\n");
  mkdirSync("out", { recursive: true });
  writeFileSync("out/apology.md", text, "utf8");
}

main();
