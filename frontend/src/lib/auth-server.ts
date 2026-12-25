import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { Pool } from "pg";

const databaseUrl =
  process.env.DATABASE_URL || "postgresql://localhost:5432/tokenshield";

const needsSsl =
  process.env.NODE_ENV === "production" ||
  databaseUrl.includes("sslmode=require") ||
  databaseUrl.includes("neon.tech");

const globalForPg = globalThis as unknown as {
  __kellaPgPool?: Pool;
};

export function getPgPool(): Pool {
  if (!globalForPg.__kellaPgPool) {
    globalForPg.__kellaPgPool = new Pool({
      connectionString: databaseUrl,
      ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
      max: 5,
    });
  }
  return globalForPg.__kellaPgPool;
}

export const betterAuthSecret =
  process.env.BETTER_AUTH_SECRET || "dev-only-better-auth-secret-change-in-production";

export const betterAuthBaseUrl =
  process.env.BETTER_AUTH_URL ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");

export const auth = betterAuth({
  database: getPgPool(),
  secret: betterAuthSecret,
  baseURL: betterAuthBaseUrl,
  emailAndPassword: {
    enabled: true,
  },
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID || "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
      enabled: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    },
    github: {
      clientId: process.env.GITHUB_CLIENT_ID || "",
      clientSecret: process.env.GITHUB_CLIENT_SECRET || "",
      enabled: Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET),
    },
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "developer",
        input: false,
      },
    },
  },
  plugins: [nextCookies()],
});
