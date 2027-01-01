export const SAVE_FAILED_EVENT = "keifi-save-failed";

export type SaveFailure = { status: number; message: string };

const reportFailure = (detail: SaveFailure) =>
  window.dispatchEvent(
    new CustomEvent<SaveFailure>(SAVE_FAILED_EVENT, { detail }),
  );

export async function postJson(url: string, body: unknown): Promise<void> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) return;
    const data = await res.json().catch(() => null);
    reportFailure({
      status: res.status,
      message: data?.error ?? "Failed to save changes",
    });
  } catch {
    reportFailure({ status: 0, message: "Connection error" });
  }
}
