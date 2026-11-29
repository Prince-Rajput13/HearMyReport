// server-only: Better Auth server instance; never import from client components.
import { db } from "@/db";
import * as schema from "@/db/schema";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";

const isStrictProduction =
  process.env.VERCEL_ENV === "production" ||
  process.env.REQUIRE_STRICT_SECRETS === "true";

if (isStrictProduction && (!process.env.BETTER_AUTH_SECRET || process.env.BETTER_AUTH_SECRET.trim().length < 16)) {
  throw new Error("CRITICAL SECURITY ERROR: BETTER_AUTH_SECRET must be configured with at least 16 characters in production environments.");
}

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
    },
  }),
  secret: process.env.BETTER_AUTH_SECRET || "dev-fallback-secret-minimum-32-chars-long",
  baseURL: process.env.BETTER_AUTH_URL || "http://localhost:3000",
  trustedOrigins: [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "https://34.100.211.242.sslip.io",
    "http://34.100.211.242.sslip.io",
    "https://*.sslip.io",
    ...(process.env.BETTER_AUTH_URL ? [process.env.BETTER_AUTH_URL] : []),
    ...(process.env.NEXT_PUBLIC_APP_URL ? [process.env.NEXT_PUBLIC_APP_URL] : []),
  ],
  rateLimit: {
    window: 10,
    max: 50,
  },
  advanced: {
    trustedProxyHeaders: true,
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 6,
  },
  user: {
    additionalFields: {
      ageBucket: {
        type: "string",
        required: false,
        defaultValue: "31-45",
        input: true,
      },
    },
  },
});
