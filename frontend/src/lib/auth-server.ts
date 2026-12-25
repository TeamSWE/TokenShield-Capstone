import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { Pool } from "pg";

export const DEVELOPER_SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days (rolling)
export const DEVELOPER_SESSION_UPDATE_AGE_SECONDS = 60 * 60 * 24; // slides forward daily
export const ADMIN_SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours (tighter admin security)

const databaseUrl =
  process.env.DATABASE_URL?.trim() || "postgresql://localhost:5432/tokenshield";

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
  process.env.BETTER_AUTH_SECRET?.trim() ||
  "dev-only-better-auth-secret-change-in-production";

export const betterAuthBaseUrl =
  process.env.BETTER_AUTH_URL?.trim() ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");

const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim() || "";
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || "";
const githubClientId = process.env.GITHUB_CLIENT_ID?.trim() || "";
const githubClientSecret = process.env.GITHUB_CLIENT_SECRET?.trim() || "";

async function enforceRoleSessionExpiry(
  session: { userId?: string; expiresAt?: Date } & Record<string, unknown>
) {
  if (!session.userId) {
    return { data: session };
  }
  try {
    const res = await getPgPool().query<{ role: string | null }>(
      `SELECT role FROM "user" WHERE id = $1 LIMIT 1`,
      [session.userId]
    );
    const role = res.rows[0]?.role;
    if (role === "admin") {
      return {
        data: {
          ...session,
          expiresAt: new Date(Date.now() + ADMIN_SESSION_TTL_SECONDS * 1000),
        },
      };
    }
  } catch {
    // fallback to default expiry if lookup fails
  }
  return { data: session };
}

export const auth = betterAuth({
  database: getPgPool(),
  secret: betterAuthSecret,
  baseURL: betterAuthBaseUrl,
  session: {
    expiresIn: DEVELOPER_SESSION_TTL_SECONDS,
    updateAge: DEVELOPER_SESSION_UPDATE_AGE_SECONDS,
  },
  emailAndPassword: {
    enabled: true,
  },
  socialProviders: {
    google: {
      clientId: googleClientId,
      clientSecret: googleClientSecret,
      enabled: Boolean(googleClientId && googleClientSecret),
    },
    github: {
      clientId: githubClientId,
      clientSecret: githubClientSecret,
      enabled: Boolean(githubClientId && githubClientSecret),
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
  databaseHooks: {
    session: {
      create: {
        before: enforceRoleSessionExpiry,
      },
      update: {
        before: enforceRoleSessionExpiry,
      },
    },
  },
  plugins: [nextCookies()],
});
