import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getValue, setValue } from "@/lib/redis";
import { parseSettings, readJson, SiteSettings, ValidationError } from "@/lib/validation";

const SETTINGS_KEY = "keifi-settings";

const defaultSettings: SiteSettings = {
  whatsappPhone: "21612345678",
  googleFormUrl: "https://forms.gle/your-form-id",
};

export async function GET() {
  try {
    const settings = await getValue<SiteSettings>(SETTINGS_KEY);
    
    if (!settings) {
      await setValue(SETTINGS_KEY, defaultSettings);
      return NextResponse.json(defaultSettings);
    }
    
    return NextResponse.json(settings);
  } catch {
    return NextResponse.json(defaultSettings);
  }
}

export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const settings = parseSettings(await readJson(request));
    await setValue(SETTINGS_KEY, settings);
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof ValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Failed to save settings" },
      { status: 500 }
    );
  }
}
