export function formatPKR(amount: number | string): string {
  const num = Number(amount || 0);
  return `Rs. ${num.toLocaleString("en-PK", { maximumFractionDigits: 0 })}`;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function getKarachiDayStartIso(): string {
  // Asia/Karachi is UTC+05:00 with no DST
  const now = new Date();
  const karachiOffsetMs = 5 * 60 * 60 * 1000;
  const karachiNow = new Date(now.getTime() + karachiOffsetMs);
  const year = karachiNow.getUTCFullYear();
  const month = karachiNow.getUTCMonth();
  const day = karachiNow.getUTCDate();
  const midnightKarachiUtcMs = Date.UTC(year, month, day, 0, 0, 0) - karachiOffsetMs;
  return new Date(midnightKarachiUtcMs).toISOString();
}

export function formatKarachiTime(iso: string): string {
  return new Intl.DateTimeFormat("en-PK", {
    timeZone: "Asia/Karachi",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(iso));
}

export function formatKarachiDateTime(iso: string): string {
  return new Intl.DateTimeFormat("en-PK", {
    timeZone: "Asia/Karachi",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(iso));
}

export function timeAgo(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m ago`;
}

export function paymentLabel(method: string): string {
  if (method === "jazzcash") return "JazzCash";
  if (method === "easypaisa") return "Easypaisa";
  return "Cash";
}
