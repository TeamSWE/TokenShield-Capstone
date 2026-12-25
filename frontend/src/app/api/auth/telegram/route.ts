import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { generateRandomString, makeSignature } from "better-auth/crypto";
import {
  ADMIN_SESSION_TTL_SECONDS,
  DEVELOPER_SESSION_TTL_SECONDS,
  betterAuthBaseUrl,
  betterAuthSecret,
  getPgPool,
} from "@/lib/auth-server";

interface TelegramAuthPayload {
  id: number | string;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  auth_date: number | string;
  hash: string;
}

const MAX_AUTH_AGE_SECONDS = 300; // 5 minutes replay protection

function verifyTelegramSignature(payload: TelegramAuthPayload, botToken: string): boolean {
  const authDate = Number(payload.auth_date);
  if (!Number.isFinite(authDate) || authDate <= 0) {
    return false;
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (nowSeconds - authDate > MAX_AUTH_AGE_SECONDS || authDate - nowSeconds > 60) {
    return false;
  }

  if (typeof payload.hash !== "string" || !/^[a-f0-9]{64}$/i.test(payload.hash)) {
    return false;
  }

  const checkPairs: string[] = [];
  const entries: Record<string, unknown> = {
    id: payload.id,
    first_name: payload.first_name,
    last_name: payload.last_name,
    username: payload.username,
    photo_url: payload.photo_url,
    auth_date: payload.auth_date,
  };

  for (const key of Object.keys(entries).sort()) {
    const val = entries[key];
    if (val !== undefined && val !== null && String(val) !== "") {
      checkPairs.push(`${key}=${String(val)}`);
    }
  }

  const dataCheckString = checkPairs.join("\n");
  const secretKey = crypto.createHash("sha256").update(botToken).digest();
  const expectedHex = crypto
    .createHmac("sha256", secretKey)
    .update(dataCheckString)
    .digest("hex");

  const expectedBuf = Buffer.from(expectedHex, "hex");
  const receivedBuf = Buffer.from(payload.hash, "hex");
  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

export async function POST(req: NextRequest) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!botToken) {
    return NextResponse.json(
      { error: "TELEGRAM_BOT_TOKEN is not configured on the server." },
      { status: 503 }
    );
  }

  let body: TelegramAuthPayload;
  try {
    body = (await req.json()) as TelegramAuthPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  if (!body?.id || !body?.first_name || !body?.auth_date || !body?.hash) {
    return NextResponse.json({ error: "Missing required Telegram auth fields." }, { status: 400 });
  }

  if (!verifyTelegramSignature(body, botToken)) {
    return NextResponse.json(
      { error: "Invalid or expired Telegram authentication signature." },
      { status: 401 }
    );
  }

  const telegramId = String(body.id);
  const fullName = [body.first_name, body.last_name].filter(Boolean).join(" ").trim();
  const email = `tg_${telegramId}@telegram.kella.local`;
  const now = new Date();

  const pool = getPgPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const existingUser = await client.query<{ id: string; role: string | null }>(
      `SELECT id, role FROM "user" WHERE email = $1 LIMIT 1`,
      [email]
    );

    let userId: string;
    let role = "developer";

    if (existingUser.rows.length > 0) {
      userId = existingUser.rows[0].id;
      role = existingUser.rows[0].role || "developer";
      await client.query(
        `UPDATE "user" SET name = $1, image = COALESCE($2, image), "updatedAt" = $3 WHERE id = $4`,
        [fullName, body.photo_url ?? null, now, userId]
      );
    } else {
      userId = generateRandomString(32);
      await client.query(
        `INSERT INTO "user" (id, name, email, "emailVerified", image, role, "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [userId, fullName, email, true, body.photo_url ?? null, role, now, now]
      );
    }

    const ttlSeconds =
      role === "admin" ? ADMIN_SESSION_TTL_SECONDS : DEVELOPER_SESSION_TTL_SECONDS;
    const expiresAt = new Date(now.getTime() + ttlSeconds * 1000);

    const existingAccount = await client.query<{ id: string }>(
      `SELECT id FROM "account" WHERE "providerId" = 'telegram' AND "accountId" = $1 LIMIT 1`,
      [telegramId]
    );

    if (existingAccount.rows.length === 0) {
      await client.query(
        `INSERT INTO "account" (id, "accountId", "providerId", "userId", "createdAt", "updatedAt")
         VALUES ($1, $2, 'telegram', $3, $4, $5)`,
        [generateRandomString(32), telegramId, userId, now, now]
      );
    }

    const sessionId = generateRandomString(32);
    const sessionToken = generateRandomString(32);
    const ipAddress = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
    const userAgent = req.headers.get("user-agent") || null;

    await client.query(
      `INSERT INTO "session" (id, "expiresAt", token, "createdAt", "updatedAt", "ipAddress", "userAgent", "userId")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [sessionId, expiresAt, sessionToken, now, now, ipAddress, userAgent, userId]
    );

    await client.query("COMMIT");

    const signature = await makeSignature(sessionToken, betterAuthSecret);
    const signedCookieValue = `${sessionToken}.${signature}`;
    const isSecure =
      betterAuthBaseUrl.startsWith("https://") || process.env.NODE_ENV === "production";
    const cookieName = isSecure ? "__Secure-better-auth.session_token" : "better-auth.session_token";

    const response = NextResponse.json({
      ok: true,
      user: {
        id: userId,
        name: fullName,
        email,
        image: body.photo_url ?? null,
        role,
      },
    });

    response.cookies.set(cookieName, signedCookieValue, {
      httpOnly: true,
      sameSite: "lax",
      secure: isSecure,
      path: "/",
      maxAge: ttlSeconds,
    });

    return response;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Failed to persist Telegram session: ${err.message}`
            : "Failed to persist Telegram session.",
      },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
