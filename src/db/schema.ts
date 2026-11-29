import { boolean, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import type { BriefingParagraph, BriefingSentence } from "@/types/domain";

// ==========================================
// BETTER AUTH TABLES
// ==========================================

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("emailVerified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
  updatedAt: timestamp("updatedAt").notNull().defaultNow(),
  // Custom user field: Age bucket for medical reference ranges
  ageBucket: text("ageBucket").notNull().default("31-45"),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expiresAt").notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
  updatedAt: timestamp("updatedAt").notNull().defaultNow(),
  ipAddress: text("ipAddress"),
  userAgent: text("userAgent"),
  userId: text("userId")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("accountId").notNull(),
  providerId: text("providerId").notNull(),
  userId: text("userId")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("accessToken"),
  refreshToken: text("refreshToken"),
  idToken: text("idToken"),
  accessTokenExpiresAt: timestamp("accessTokenExpiresAt"),
  refreshTokenExpiresAt: timestamp("refreshTokenExpiresAt"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
  updatedAt: timestamp("updatedAt").notNull().defaultNow(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expiresAt").notNull(),
  createdAt: timestamp("createdAt").defaultNow(),
  updatedAt: timestamp("updatedAt").defaultNow(),
});

// ==========================================
// HEARMYREPORT DOMAIN TABLES
// ==========================================

export const associates = pgTable("associates", {
  id: text("id").primaryKey(),
  userId: text("userId")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  optedIn: boolean("optedIn").notNull().default(false),
  name: text("name"),
  email: text("email"),
  phone: text("phone"),
  shareValues: boolean("shareValues").notNull().default(false),
  consentConfirmedAt: timestamp("consentConfirmedAt"),
  verificationToken: text("verificationToken"),
  verifiedAt: timestamp("verifiedAt"),
  unsubscribedAt: timestamp("unsubscribedAt"),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
  updatedAt: timestamp("updatedAt").notNull().defaultNow(),
});

export const reportSessions = pgTable("reportSessions", {
  id: text("id").primaryKey(),
  userId: text("userId")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  reportLabel: text("reportLabel").notNull(),
  pdfFileName: text("pdfFileName"),
  pdfBase64: text("pdfBase64"),
  parsedReportJson: text("parsedReportJson"),
  briefingParagraphs: jsonb("briefingParagraphs").$type<BriefingParagraph[]>(),
  templateSentences: jsonb("templateSentences").$type<BriefingSentence[]>(),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
});

export const historyItems = pgTable("historyItems", {
  id: text("id").primaryKey(),
  reportSessionId: text("reportSessionId")
    .notNull()
    .references(() => reportSessions.id, { onDelete: "cascade" }),
  userId: text("userId")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(), // "BRIEFING" | "QA" | "ALERT"
  userQuestionText: text("userQuestionText"),
  spokenText: text("spokenText").notNull(),
  citationsJson: text("citationsJson"),
  verified: boolean("verified").notNull().default(false),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
});
