import { integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const profiles = sqliteTable("profiles", {
  id: text().primaryKey(),
  email: text().notNull(),
  name: text().notNull(),
  control: text().notNull().unique(),
  role: text().notNull(),
  active: integer().notNull().default(1),
}, t => [uniqueIndex("profile_email_role").on(t.email,t.role)]);

export const settings = sqliteTable("settings", {
  key: text().primaryKey(),
  value: text().notNull(),
});

export const jornadas = sqliteTable("jornadas", {
  number: integer().primaryKey(),
  opens: text().notNull(),
  closes: text().notNull(),
});

export const assignments = sqliteTable("assignments", {
  id: text().primaryKey(),
  profile: text().notNull().references(() => profiles.id),
  day: integer().notNull(),
  position: integer().notNull(),
  problem: text().notNull(),
  payload: text().notNull(),
  seed: text().notNull(),
}, t => [uniqueIndex("assignment_position").on(t.profile,t.day,t.position)]);

export const submissions = sqliteTable("submissions", {
  id: text().primaryKey(),
  assignment: text().notNull().references(() => assignments.id),
  batch: text().notNull(),
  attempt: integer().notNull(),
  name: text().notNull(),
  sha: text().notNull(),
  size: integer().notNull(),
  received: text().notNull(),
  status: text().notNull().default("pending"),
  technical: integer(),
  technicalOverride: integer("technical_override"),
  documentation: integer(),
  rubric: text(),
  feedback: text(),
  lease: text(),
  leasedUntil: text("leased_until"),
  objectKey: text("object_key"),
  infraFailures: integer("infra_failures").notNull().default(0),
  retryAfter: text("retry_after"),
  technicalDetail: text("technical_detail"),
}, t => [uniqueIndex("submission_attempt").on(t.assignment,t.attempt)]);

export const classifications = sqliteTable("classifications", {
  id: text().primaryKey(),
  level: text().notNull(),
  eligible: integer().notNull(),
});

export const audit = sqliteTable("audit", {
  id: text().primaryKey(),
  at: text().notNull(),
  actor: text().notNull(),
  action: text().notNull(),
  target: text().notNull(),
});

export const evaluatorReports = sqliteTable("evaluator_reports", {
  id: text().primaryKey(),
  submission: text(),
  kind: text().notNull(),
  digest: text(),
  detail: text().notNull(),
  at: text().notNull(),
});
