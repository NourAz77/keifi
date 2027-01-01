import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getRedis } from "@/lib/redis";

const SESSION_COOKIE = "keifi-admin-session";
const SESSION_TTL_SECONDS = 60 * 60 * 8;
const MAX_LOGIN_ATTEMPTS = 5;
const LOGIN_WINDOW_SECONDS = 60 * 15;

const sha256 = (value: string) => createHash("sha256").update(value).digest();

const sessionKey = (token: string) =>
  `keifi-session:${sha256(token).toString("hex")}`;

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict" as const,
  path: "/",
};

const loginAttemptsKey = (request: Request) => {
  const ip =
    request.headers.get("x-real-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0].trim() ??
    "unknown";
  return `keifi-login-attempts:${sha256(ip).toString("hex")}`;
};

export function isPasswordValid(input: unknown, expected: string): boolean {
  return (
    typeof input === "string" && timingSafeEqual(sha256(input), sha256(expected))
  );
}

export async function registerLoginAttempt(request: Request): Promise<boolean> {
  const key = loginAttemptsKey(request);
  const result = await getRedis()
    .multi()
    .set(key, 0, "EX", LOGIN_WINDOW_SECONDS, "NX")
    .incr(key)
    .exec();
  const attempts = result?.[1]?.[1];
  if (typeof attempts !== "number") {
    throw new Error("Unable to record login attempt");
  }
  return attempts <= MAX_LOGIN_ATTEMPTS;
}

export async function clearLoginAttempts(request: Request): Promise<void> {
  await getRedis().del(loginAttemptsKey(request));
}

export async function createSession(): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  await getRedis().set(sessionKey(token), "1", "EX", SESSION_TTL_SECONDS);
  (await cookies()).set(SESSION_COOKIE, token, {
    ...cookieOptions,
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  store.set(SESSION_COOKIE, "", { ...cookieOptions, maxAge: 0 });
  if (token) await getRedis().del(sessionKey(token));
}

export async function isAdmin(): Promise<boolean> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return false;
  return (await getRedis().exists(sessionKey(token))) === 1;
}

export async function requireAdmin(): Promise<NextResponse | null> {
  try {
    if (await isAdmin()) return null;
  } catch {
    return NextResponse.json(
      { error: "Service unavailable" },
      { status: 503 },
    );
  }
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}
