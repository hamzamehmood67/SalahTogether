import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  type Circle,
  type Settings,
} from "../src/lib/domain";
import {
  buildExport,
  exportFileName,
  recordsCsv,
  sortRecords,
} from "../src/lib/export";

const settings: Settings = {
  ...DEFAULT_SETTINGS,
  name: "Yusuf",
  onboarded: true,
  gender: "male",
};
const records = [
  { date: "2026-09-29", prayer: "asr" as const },
  { date: "2026-09-28", prayer: "isha" as const },
  { date: "2026-09-29", prayer: "fajr" as const },
  { date: "2026-09-28", prayer: "fajr" as const },
];
const circles: Circle[] = [
  {
    id: "c1",
    name: "The Rahman Family",
    code: "FAMILY12",
    owner: "me",
    goal: 35,
    members: [
      { id: "me", name: "Yusuf", records },
      {
        id: "ammi",
        name: "Ammi",
        records: [{ date: "2026-09-29", prayer: "dhuhr" }],
      },
    ],
  },
  {
    id: "c2",
    name: "Friends of the Masjid",
    owner: "bilal",
    goal: 25,
    members: [{ id: "bilal", name: "Bilal", records: [] }],
  },
];
const now = new Date("2026-09-29T20:30:00Z");

describe("data export", () => {
  it("holds your profile, your records and your circles' names and roles", () => {
    const data = buildExport({ userId: "me", settings, records, circles }, now);
    expect(data).toEqual({
      app: "Saff",
      exportedAt: "2026-09-29T20:30:00.000Z",
      profile: settings,
      records: [
        { date: "2026-09-28", prayer: "fajr" },
        { date: "2026-09-28", prayer: "isha" },
        { date: "2026-09-29", prayer: "fajr" },
        { date: "2026-09-29", prayer: "asr" },
      ],
      circles: [
        { name: "The Rahman Family", role: "admin", goal: 35 },
        { name: "Friends of the Masjid", role: "member", goal: 25 },
      ],
    });
  });

  it("leaves out other members, their history and invite codes", () => {
    const data = buildExport({ userId: "me", settings, records, circles }, now);
    const text = JSON.stringify(data);
    expect(text).not.toContain("Ammi");
    expect(text).not.toContain("Bilal");
    expect(data.records.map((r) => r.prayer)).not.toContain("dhuhr");
    expect(text).not.toContain("FAMILY12");
  });

  it("does not reorder the records it was given", () => {
    const before = records.map((r) => r.date + r.prayer);
    sortRecords(records);
    expect(records.map((r) => r.date + r.prayer)).toEqual(before);
  });

  it("writes records as date,prayer CSV, oldest first, with a header", () => {
    expect(recordsCsv(records)).toBe(
      "date,prayer\n2026-09-28,fajr\n2026-09-28,isha\n2026-09-29,fajr\n2026-09-29,asr\n",
    );
    expect(recordsCsv([])).toBe("date,prayer\n");
  });

  it("names the file for the day in your timezone", () => {
    expect(exportFileName("Asia/Karachi", "json", now)).toBe(
      "saff-data-2026-09-30.json",
    );
    expect(exportFileName("America/New_York", "json", now)).toBe(
      "saff-data-2026-09-29.json",
    );
    expect(exportFileName("Asia/Karachi", "csv", now)).toBe(
      "saff-records-2026-09-30.csv",
    );
    expect(exportFileName("Not/AZone", "json", now)).toBe(
      "saff-data-2026-09-29.json",
    );
  });
});
