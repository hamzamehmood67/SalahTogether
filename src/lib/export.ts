// "Download my data": a copy of the signed-in person's own data, built on the
// device from what get_dashboard already loaded. Other members' prayer
// history and names stay out; only the circles' names and your role in them.
import {
  PRAYERS,
  dateKey,
  type Circle,
  type RecordItem,
  type Settings,
} from "./domain";

export interface ExportInput {
  userId: string;
  settings: Settings;
  records: RecordItem[];
  circles: Circle[];
}

export interface SaffExport {
  app: "Saff";
  exportedAt: string;
  profile: Settings;
  records: RecordItem[];
  circles: { name: string; role: "admin" | "member"; goal: number }[];
}

// Oldest first; within a day, in prayer order.
export function sortRecords(records: RecordItem[]) {
  return [...records].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      PRAYERS.indexOf(a.prayer) - PRAYERS.indexOf(b.prayer),
  );
}

export function buildExport(input: ExportInput, now = new Date()): SaffExport {
  return {
    app: "Saff",
    exportedAt: now.toISOString(),
    profile: { ...input.settings },
    records: sortRecords(input.records).map(({ date, prayer }) => ({
      date,
      prayer,
    })),
    circles: input.circles.map((c) => ({
      name: c.name,
      role: c.owner === input.userId ? "admin" : "member",
      goal: c.goal,
    })),
  };
}

export function recordsCsv(records: RecordItem[]) {
  return ["date,prayer"]
    .concat(sortRecords(records).map((r) => `${r.date},${r.prayer}`))
    .join("\n")
    .concat("\n");
}

// Named for the day in the person's own timezone: saff-data-2026-09-29.json.
export function exportFileName(
  timezone: string,
  extension: "json" | "csv",
  now = new Date(),
) {
  let day: string;
  try {
    day = dateKey(now, timezone);
  } catch {
    day = now.toISOString().slice(0, 10);
  }
  return `saff-${extension === "csv" ? "records" : "data"}-${day}.${extension}`;
}

// Saves text as a file through a temporary link, then releases the object URL.
export function downloadFile(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Some browsers read the URL after click() returns, so release it a moment later.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
