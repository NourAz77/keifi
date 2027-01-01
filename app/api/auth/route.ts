import { NextResponse } from "next/server";
import {
  clearLoginAttempts,
  createSession,
  destroySession,
  isPasswordValid,
  registerLoginAttempt,
  requireAdmin,
} from "@/lib/auth";
import { readJson, ValidationError } from "@/lib/validation";

export async function GET() {
  return (await requireAdmin()) ?? NextResponse.json({ success: true });
}

export async function POST(request: Request) {
  const adminPassword = process.env.ADMIN_PASSWORD;

  if (!adminPassword) {
    console.error("ADMIN_PASSWORD is not set");
    return NextResponse.json({ error: "Login unavailable" }, { status: 503 });
  }

  try {
    const body = (await readJson(request, 4096)) as {
      password?: unknown;
    } | null;

    if (!(await registerLoginAttempt(request))) {
      return NextResponse.json(
        { error: "Too many attempts. Try again in 15 minutes." },
        { status: 429 },
      );
    }

    if (!isPasswordValid(body?.password, adminPassword)) {
      return NextResponse.json({ error: "Invalid password" }, { status: 401 });
    }

    await clearLoginAttempts(request);
    await createSession();
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof ValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ error: "Login unavailable" }, { status: 503 });
  }
}

export async function DELETE() {
  try {
    await destroySession();
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Logout failed" }, { status: 503 });
  }
}
