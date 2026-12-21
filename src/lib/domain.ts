import {
  Coordinates,
  CalculationMethod,
  PrayerTimes,
  Madhab,
  HighLatitudeRule,
  Qibla,
} from "adhan";
export const PRAYERS = ["fajr", "dhuhr", "asr", "maghrib", "isha"] as const;
export type Prayer = (typeof PRAYERS)[number];
export const NAMES = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];
export const ARABIC = ["الفجر", "الظهر", "العصر", "المغرب", "العشاء"];
// Picks the person's character: a boy in a kufi or a girl in a hijab.
export type Gender = "male" | "female";
export interface Settings {
  name: string;
  city: string;
  latitude: number;
  longitude: number;
  timezone: string;
  method: string;
  hanafi: boolean;
  reminders: boolean;
  nudges: boolean;
  offset: number;
  reminderPrayers: Prayer[];
  onboarded: boolean;
  // Unset until chosen; the app shows a neutral character meanwhile.
  gender?: Gender;
}
export interface RecordItem {
  date: string;
  prayer: Prayer;
}
export interface Member {
  id: string;
  name: string;
  records: RecordItem[];
  nudges?: boolean;
  gender?: Gender | null;
  timezone?: string;
  localDate?: string;
}
export interface Circle {
  id: string;
  name: string;
  // Members see the code only while the owner (shown as admin) allows member invites.
  code?: string;
  owner: string;
  goal: number;
  membersCanInvite?: boolean;
  members: Member[];
}
export const DEFAULT_SETTINGS: Settings = {
  name: "Friend",
  city: "Lahore, PK",
  latitude: 31.5204,
  longitude: 74.3587,
  timezone: "Asia/Karachi",
  method: "Karachi",
  hanafi: true,
  reminders: false,
  nudges: false,
  offset: 0,
  reminderPrayers: [...PRAYERS],
  onboarded: false,
};
// Calculation methods that adhan provides and save_settings accepts, with
// a short label for Today and a full one for Settings.
export const METHODS = [
  { id: "MuslimWorldLeague", short: "MWL", label: "Muslim World League" },
  { id: "NorthAmerica", short: "ISNA", label: "ISNA (North America)" },
  {
    id: "MoonsightingCommittee",
    short: "Moonsighting",
    label: "Moonsighting Committee",
  },
  {
    id: "Karachi",
    short: "Karachi",
    label: "University of Islamic Sciences, Karachi",
  },
  { id: "UmmAlQura", short: "Umm al-Qura", label: "Umm al-Qura, Makkah" },
  { id: "Dubai", short: "Dubai", label: "Dubai (UAE)" },
  { id: "Egyptian", short: "Egyptian", label: "Egyptian General Authority" },
  { id: "Turkey", short: "Diyanet", label: "Diyanet (Türkiye)" },
  { id: "Tehran", short: "Tehran", label: "Institute of Geophysics, Tehran" },
  {
    id: "Singapore",
    short: "MUIS",
    label: "Singapore, Malaysia, Indonesia",
  },
] as const;
export function methodLabel(method: string, full = false) {
  const m = METHODS.find((x) => x.id === method);
  return m ? (full ? m.label : m.short) : method;
}
// Older names some browsers still report for a zone.
const ZONE_ALIASES: Record<string, string> = {
  "Asia/Calcutta": "Asia/Kolkata",
  "Asia/Dacca": "Asia/Dhaka",
  "Asia/Katmandu": "Asia/Kathmandu",
  "Asia/Istanbul": "Europe/Istanbul",
  Turkey: "Europe/Istanbul",
  Iran: "Asia/Tehran",
  Egypt: "Africa/Cairo",
  Singapore: "Asia/Singapore",
  "Asia/Ujung_Pandang": "Asia/Makassar",
  "America/Montreal": "America/Toronto",
  "America/Buenos_Aires": "America/Argentina/Buenos_Aires",
  "Europe/Belfast": "Europe/London",
  GB: "Europe/London",
  Eire: "Europe/Dublin",
};
export function canonicalZone(timezone: string) {
  return ZONE_ALIASES[timezone] ?? timezone;
}
const NORTH_AMERICA =
  /^(America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Detroit|Boise|Juneau|Sitka|Nome|Adak|Metlakatla|Yakutat|Menominee|Indianapolis|Louisville|Indiana\/.+|Kentucky\/.+|North_Dakota\/.+|Toronto|Montreal|Vancouver|Edmonton|Winnipeg|Regina|Halifax|St_Johns|Moncton|Glace_Bay|Goose_Bay|Whitehorse|Dawson|Dawson_Creek|Creston|Fort_Nelson|Yellowknife|Iqaluit|Rankin_Inlet|Resolute|Cambridge_Bay|Inuvik|Swift_Current|Thunder_Bay|Nipigon|Rainy_River|Atikokan|Pangnirtung|Coral_Harbour)|(US|Canada)\/.+|Pacific\/Honolulu)$/;
const SOUTH_ASIA = [
  "Asia/Karachi",
  "Asia/Kolkata",
  "Asia/Dhaka",
  "Asia/Kabul",
  "Asia/Kathmandu",
  "Asia/Thimphu",
];
const CENTRAL_ASIA =
  /^Asia\/(Tashkent|Samarkand|Almaty|Qyzylorda|Qostanay|Aqtobe|Aqtau|Atyrau|Oral|Bishkek|Dushanbe|Ashgabat)$/;
const SOUTHEAST_ASIA =
  /^Asia\/(Kuala_Lumpur|Kuching|Singapore|Jakarta|Pontianak|Makassar|Jayapura|Brunei)$/;
// The method most mosques use where this timezone is, and whether the
// region follows the Hanafi Asr (South Asia, Türkiye and Central Asia).
export function recommendedMethod(timezone: string): {
  method: string;
  hanafi: boolean;
} {
  const zone = canonicalZone(timezone);
  if (SOUTH_ASIA.includes(zone)) return { method: "Karachi", hanafi: true };
  if (zone === "Asia/Colombo" || zone === "Indian/Maldives")
    return { method: "Karachi", hanafi: false };
  if (zone === "Europe/Istanbul") return { method: "Turkey", hanafi: true };
  if (CENTRAL_ASIA.test(zone))
    return { method: "MuslimWorldLeague", hanafi: true };
  if (NORTH_AMERICA.test(zone))
    return { method: "NorthAmerica", hanafi: false };
  if (/^Europe\/(London|Dublin|Guernsey|Jersey|Isle_of_Man)$/.test(zone))
    return { method: "MoonsightingCommittee", hanafi: false };
  // Qatar's own method (Isha 90 minutes after Maghrib) is closest to Umm al-Qura.
  if (["Asia/Riyadh", "Asia/Aden", "Asia/Qatar"].includes(zone))
    return { method: "UmmAlQura", hanafi: false };
  if (zone === "Asia/Dubai" || zone === "Asia/Muscat")
    return { method: "Dubai", hanafi: false };
  if (zone === "Asia/Tehran") return { method: "Tehran", hanafi: false };
  if (SOUTHEAST_ASIA.test(zone)) return { method: "Singapore", hanafi: false };
  if (zone.startsWith("Africa/")) return { method: "Egyptian", hanafi: false };
  // Europe, Australia, Kuwait (18°/17.5°, closest to MWL) and everywhere else.
  return { method: "MuslimWorldLeague", hanafi: false };
}
export interface Place {
  city: string;
  latitude: number;
  longitude: number;
  timezone: string;
  method: string;
  hanafi: boolean;
  // Another spelling to search by, such as Mecca for Makkah.
  aka?: string;
}
const place = (
  city: string,
  latitude: number,
  longitude: number,
  timezone: string,
  aka?: string,
): Place => ({
  city,
  latitude,
  longitude,
  timezone,
  ...recommendedMethod(timezone),
  ...(aka ? { aka } : {}),
});
// Location fields only: picking a city must not reset other preferences.
// The first five are the prototype's cities: saved settings match them by
// name, so keep those names. Within a timezone, the first city listed is the
// one a new account in that timezone starts with.
export const CITIES: Place[] = [
  {
    city: DEFAULT_SETTINGS.city,
    latitude: DEFAULT_SETTINGS.latitude,
    longitude: DEFAULT_SETTINGS.longitude,
    timezone: DEFAULT_SETTINGS.timezone,
    method: DEFAULT_SETTINGS.method,
    hanafi: DEFAULT_SETTINGS.hanafi,
  },
  place("Karachi, PK", 24.8607, 67.0011, "Asia/Karachi"),
  place("Dubai, AE", 25.2048, 55.2708, "Asia/Dubai"),
  place("London, UK", 51.5074, -0.1278, "Europe/London"),
  place("Toronto, CA", 43.6532, -79.3832, "America/Toronto"),
  // South Asia
  place("Islamabad, PK", 33.6844, 73.0479, "Asia/Karachi"),
  place("Delhi, IN", 28.6139, 77.209, "Asia/Kolkata"),
  place("Mumbai, IN", 19.076, 72.8777, "Asia/Kolkata"),
  place("Hyderabad, IN", 17.385, 78.4867, "Asia/Kolkata"),
  place("Dhaka, BD", 23.8103, 90.4125, "Asia/Dhaka"),
  place("Kabul, AF", 34.5553, 69.2075, "Asia/Kabul"),
  place("Kathmandu, NP", 27.7172, 85.324, "Asia/Kathmandu"),
  place("Colombo, LK", 6.9271, 79.8612, "Asia/Colombo"),
  place("Malé, MV", 4.1755, 73.5093, "Indian/Maldives", "Male"),
  // Gulf and Middle East
  place("Abu Dhabi, AE", 24.4539, 54.3773, "Asia/Dubai"),
  place("Riyadh, SA", 24.7136, 46.6753, "Asia/Riyadh"),
  place("Jeddah, SA", 21.4858, 39.1925, "Asia/Riyadh"),
  place("Makkah, SA", 21.3891, 39.8579, "Asia/Riyadh", "Mecca"),
  place("Madinah, SA", 24.5247, 39.5692, "Asia/Riyadh", "Medina"),
  place("Doha, QA", 25.2854, 51.531, "Asia/Qatar"),
  place("Kuwait City, KW", 29.3759, 47.9774, "Asia/Kuwait"),
  place("Manama, BH", 26.2285, 50.586, "Asia/Bahrain"),
  place("Muscat, OM", 23.588, 58.3829, "Asia/Muscat"),
  place("Sanaa, YE", 15.3694, 44.191, "Asia/Aden"),
  place("Amman, JO", 31.9454, 35.9284, "Asia/Amman"),
  place("Baghdad, IQ", 33.3152, 44.3661, "Asia/Baghdad"),
  place("Beirut, LB", 33.8938, 35.5018, "Asia/Beirut"),
  place("Damascus, SY", 33.5138, 36.2765, "Asia/Damascus"),
  place("Tehran, IR", 35.6892, 51.389, "Asia/Tehran"),
  place("Istanbul, TR", 41.0082, 28.9784, "Europe/Istanbul"),
  place("Ankara, TR", 39.9334, 32.8597, "Europe/Istanbul"),
  // Central Asia and the Caucasus
  place("Tashkent, UZ", 41.2995, 69.2401, "Asia/Tashkent"),
  place("Almaty, KZ", 43.222, 76.8512, "Asia/Almaty"),
  place("Baku, AZ", 40.4093, 49.8671, "Asia/Baku"),
  // Southeast and East Asia
  place("Kuala Lumpur, MY", 3.139, 101.6869, "Asia/Kuala_Lumpur"),
  place("Singapore, SG", 1.3521, 103.8198, "Asia/Singapore"),
  place("Jakarta, ID", -6.2088, 106.8456, "Asia/Jakarta"),
  place("Makassar, ID", -5.1477, 119.4327, "Asia/Makassar"),
  place("Bandar Seri Begawan, BN", 4.9031, 114.9398, "Asia/Brunei"),
  place("Manila, PH", 14.5995, 120.9842, "Asia/Manila"),
  place("Bangkok, TH", 13.7563, 100.5018, "Asia/Bangkok"),
  place("Beijing, CN", 39.9042, 116.4074, "Asia/Shanghai"),
  place("Hong Kong, HK", 22.3193, 114.1694, "Asia/Hong_Kong"),
  place("Tokyo, JP", 35.6762, 139.6503, "Asia/Tokyo"),
  // Africa
  place("Cairo, EG", 30.0444, 31.2357, "Africa/Cairo"),
  place("Casablanca, MA", 33.5731, -7.5898, "Africa/Casablanca"),
  place("Algiers, DZ", 36.7538, 3.0588, "Africa/Algiers"),
  place("Tunis, TN", 36.8065, 10.1815, "Africa/Tunis"),
  place("Tripoli, LY", 32.8872, 13.1913, "Africa/Tripoli"),
  place("Khartoum, SD", 15.5007, 32.5599, "Africa/Khartoum"),
  place("Lagos, NG", 6.5244, 3.3792, "Africa/Lagos"),
  place("Kano, NG", 12.0022, 8.592, "Africa/Lagos"),
  place("Accra, GH", 5.6037, -0.187, "Africa/Accra"),
  place("Dakar, SN", 14.7167, -17.4677, "Africa/Dakar"),
  place("Addis Ababa, ET", 9.03, 38.74, "Africa/Addis_Ababa"),
  place("Mogadishu, SO", 2.0469, 45.3182, "Africa/Mogadishu"),
  place("Nairobi, KE", -1.2921, 36.8219, "Africa/Nairobi"),
  place("Dar es Salaam, TZ", -6.7924, 39.2083, "Africa/Dar_es_Salaam"),
  place("Johannesburg, ZA", -26.2041, 28.0473, "Africa/Johannesburg"),
  place("Cape Town, ZA", -33.9249, 18.4241, "Africa/Johannesburg"),
  // Europe
  place("Birmingham, UK", 52.4862, -1.8904, "Europe/London"),
  place("Manchester, UK", 53.4808, -2.2426, "Europe/London"),
  place("Dublin, IE", 53.3498, -6.2603, "Europe/Dublin"),
  place("Paris, FR", 48.8566, 2.3522, "Europe/Paris"),
  place("Brussels, BE", 50.8503, 4.3517, "Europe/Brussels"),
  place("Amsterdam, NL", 52.3676, 4.9041, "Europe/Amsterdam"),
  place("Berlin, DE", 52.52, 13.405, "Europe/Berlin"),
  place("Copenhagen, DK", 55.6761, 12.5683, "Europe/Copenhagen"),
  place("Stockholm, SE", 59.3293, 18.0686, "Europe/Stockholm"),
  place("Oslo, NO", 59.9139, 10.7522, "Europe/Oslo"),
  place("Zurich, CH", 47.3769, 8.5417, "Europe/Zurich"),
  place("Vienna, AT", 48.2082, 16.3738, "Europe/Vienna"),
  place("Madrid, ES", 40.4168, -3.7038, "Europe/Madrid"),
  place("Rome, IT", 41.9028, 12.4964, "Europe/Rome"),
  place("Sarajevo, BA", 43.8563, 18.4131, "Europe/Sarajevo"),
  place("Moscow, RU", 55.7558, 37.6173, "Europe/Moscow"),
  // North America
  place("New York, US", 40.7128, -74.006, "America/New_York"),
  place("Chicago, US", 41.8781, -87.6298, "America/Chicago"),
  place("Houston, US", 29.7604, -95.3698, "America/Chicago"),
  place("Dallas, US", 32.7767, -96.797, "America/Chicago"),
  place("Detroit, US", 42.3314, -83.0458, "America/Detroit"),
  place("Washington, DC, US", 38.9072, -77.0369, "America/New_York"),
  place("Denver, US", 39.7392, -104.9903, "America/Denver"),
  place("Phoenix, US", 33.4484, -112.074, "America/Phoenix"),
  place("Los Angeles, US", 34.0522, -118.2437, "America/Los_Angeles"),
  place("Montreal, CA", 45.5017, -73.5673, "America/Toronto"),
  place("Calgary, CA", 51.0447, -114.0719, "America/Edmonton"),
  place("Vancouver, CA", 49.2827, -123.1207, "America/Vancouver"),
  place("Winnipeg, CA", 49.8951, -97.1384, "America/Winnipeg"),
  place("Mexico City, MX", 19.4326, -99.1332, "America/Mexico_City"),
  // South America and Oceania
  place("São Paulo, BR", -23.5505, -46.6333, "America/Sao_Paulo", "Sao Paulo"),
  place(
    "Buenos Aires, AR",
    -34.6037,
    -58.3816,
    "America/Argentina/Buenos_Aires",
  ),
  place("Sydney, AU", -33.8688, 151.2093, "Australia/Sydney"),
  place("Melbourne, AU", -37.8136, 144.9631, "Australia/Melbourne"),
  place("Brisbane, AU", -27.4698, 153.0251, "Australia/Brisbane"),
  place("Perth, AU", -31.9505, 115.8605, "Australia/Perth"),
  place("Auckland, NZ", -36.8485, 174.7633, "Pacific/Auckland"),
];
// Just the settings fields a place sets (no search spelling).
export function placeSettings(p: Place) {
  return {
    city: p.city,
    latitude: p.latitude,
    longitude: p.longitude,
    timezone: p.timezone,
    method: p.method,
    hanafi: p.hanafi,
  };
}
// The timezone this device's clock uses, or UTC when it cannot be read.
export function browserTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}
// Minutes ahead of UTC in this timezone at this moment (NaN when invalid).
export function utcOffset(timezone: string, at = new Date()) {
  try {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-US", {
        timeZone: timezone,
        hourCycle: "h23",
        year: "numeric",
        month: "numeric",
        day: "numeric",
        hour: "numeric",
        minute: "numeric",
      })
        .formatToParts(at)
        .map((p) => [p.type, p.value]),
    );
    const local = Date.UTC(
      +parts.year,
      +parts.month - 1,
      +parts.day,
      +parts.hour,
      +parts.minute,
    );
    return Math.round(
      (local - Math.floor(at.getTime() / 60000) * 60000) / 60000,
    );
  } catch {
    return NaN;
  }
}
// Great-circle distance in kilometres.
export function distanceKm(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
) {
  const rad = Math.PI / 180,
    dLat = (b.latitude - a.latitude) * rad,
    dLon = (b.longitude - a.longitude) * rad,
    h =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(a.latitude * rad) *
        Math.cos(b.latitude * rad) *
        Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}
// Known cities nearest to a point, closest first.
export function nearestCities(
  point: { latitude: number; longitude: number },
  count = 6,
) {
  return [...CITIES]
    .sort((a, b) => distanceKm(point, a) - distanceKm(point, b))
    .slice(0, count);
}
// The first city listed in this timezone, if there is one.
export function cityInTimezone(timezone: string) {
  const zone = canonicalZone(timezone);
  return CITIES.find((c) => c.timezone === zone);
}
// Where a new account starts: the main known city in the device's timezone,
// otherwise the known city whose clock matches the device's most closely.
export function placeForTimezone(timezone: string, at = new Date()): Place {
  const match = cityInTimezone(timezone);
  if (match) return match;
  const offset = utcOffset(timezone, at);
  if (Number.isNaN(offset)) return CITIES[0];
  return CITIES.reduce((best, c) =>
    Math.abs(utcOffset(c.timezone, at) - offset) <
    Math.abs(utcOffset(best.timezone, at) - offset)
      ? c
      : best,
  );
}
// A position from the device's GPS, named after a known city when one is
// close and given the method recommended for the device's timezone.
export function gpsPlace(
  latitude: number,
  longitude: number,
  timezone = browserTimezone(),
): Place {
  const [near] = nearestCities({ latitude, longitude }, 1);
  return {
    city:
      near && distanceKm({ latitude, longitude }, near) <= 60
        ? "Near " + near.city
        : "Current location",
    latitude,
    longitude,
    timezone,
    ...recommendedMethod(timezone),
  };
}
const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
// Cities whose name (or other spelling) contains the search, best first.
export function searchCities(query: string, limit = 8) {
  const q = fold(query.trim());
  if (!q) return [];
  const starts = (c: Place) =>
    [c.city, c.aka ?? ""].some((name) => fold(name).startsWith(q));
  return CITIES.filter((c) => fold(c.city + " " + (c.aka ?? "")).includes(q))
    .sort((a, b) => Number(starts(b)) - Number(starts(a)))
    .slice(0, limit);
}
// True when the device's clock is in a different UTC offset from the saved
// timezone right now, as after travelling.
export function clockDiffers(saved: string, device: string, at = new Date()) {
  const a = utcOffset(saved, at),
    b = utcOffset(device, at);
  return !Number.isNaN(a) && !Number.isNaN(b) && a !== b;
}
export function dateKey(date = new Date(), timezone = browserTimezone()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}
export function shiftDate(key: string, n: number) {
  const d = new Date(key + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
// The Monday that starts the week containing this date key.
export function weekStart(key: string) {
  return shiftDate(key, -((new Date(key + "T12:00:00Z").getUTCDay() + 6) % 7));
}
export function countDay(records: RecordItem[], day: string) {
  return new Set(records.filter((r) => r.date === day).map((r) => r.prayer))
    .size;
}
export function streak(records: RecordItem[], today: string, prayer?: Prayer) {
  const valid = (day: string) =>
    prayer
      ? records.some((r) => r.date === day && r.prayer === prayer)
      : countDay(records, day) === 5;
  let d = valid(today) ? today : shiftDate(today, -1),
    n = 0;
  while (valid(d)) {
    n++;
    d = shiftDate(d, -1);
  }
  return n;
}
export function bestStreak(records: RecordItem[]) {
  const days = [...new Set(records.map((r) => r.date))].sort();
  let best = 0,
    run = 0,
    prev = "";
  for (const day of days) {
    run =
      countDay(records, day) === 5
        ? prev === shiftDate(day, -1)
          ? run + 1
          : 1
        : 0;
    best = Math.max(best, run);
    prev = day;
  }
  return best;
}
export function prayerTimes(
  settings: Settings,
  key = dateKey(new Date(), settings.timezone),
) {
  const [y, m, d] = key.split("-").map(Number);
  const factory =
    CalculationMethod[settings.method as keyof typeof CalculationMethod];
  const params =
    typeof factory === "function" ? factory() : CalculationMethod.Karachi();
  params.madhab = settings.hanafi ? Madhab.Hanafi : Madhab.Shafi;
  const coordinates = new Coordinates(settings.latitude, settings.longitude);
  // Above 48° the twilight angles can fail in summer, and adhan's default
  // (middle of the night) would push Isha past midnight; a seventh of the
  // night keeps Fajr and Isha on their own day, as most of those mosques do.
  params.highLatitudeRule = HighLatitudeRule.recommended(coordinates);
  return new PrayerTimes(coordinates, new Date(y, m - 1, d), params);
}
// True once a prayer's own time has ended: Fajr at sunrise, Isha at the next
// day's Fajr, and every other prayer when the next one begins.
export function missedWindow(
  settings: Settings,
  prayer: Prayer,
  key: string,
  now = new Date(),
) {
  const t = prayerTimes(settings, key);
  const end = {
    fajr: t.sunrise,
    dhuhr: t.asr,
    asr: t.maghrib,
    maghrib: t.isha,
    isha: prayerTimes(settings, shiftDate(key, 1)).fajr,
  }[prayer];
  return now >= end;
}
export function timeLabel(d: Date, timezone: string) {
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: timezone,
  }).format(d);
}
export const HIJRI_MONTHS = [
  "Muharram",
  "Safar",
  "Rabiʿ al-Awwal",
  "Rabiʿ al-Thani",
  "Jumada al-Awwal",
  "Jumada al-Thani",
  "Rajab",
  "Shaʿban",
  "Ramadan",
  "Shawwal",
  "Dhu al-Qiʿdah",
  "Dhu al-Hijjah",
];
let hijriFormat: Intl.DateTimeFormat | null | undefined;
// The Umm al-Qura date of a civil day (a date key in the person's own
// timezone), e.g. "18 Rabiʿ al-Thani 1448". Returns "" where the browser
// has no Islamic calendar: Intl then silently falls back to Gregorian.
export function hijriDate(day: string) {
  if (hijriFormat === undefined) {
    try {
      const f = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
        day: "numeric",
        month: "numeric",
        year: "numeric",
        timeZone: "UTC",
      });
      hijriFormat =
        f.resolvedOptions().calendar === "islamic-umalqura" ? f : null;
    } catch {
      hijriFormat = null;
    }
  }
  if (!hijriFormat) return "";
  const parts = hijriFormat.formatToParts(new Date(day + "T12:00:00Z"));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value);
  const month = HIJRI_MONTHS[part("month") - 1];
  if (!month || !part("day") || !part("year")) return "";
  return part("day") + " " + month + " " + part("year");
}
export const KAABA = { latitude: 21.4225241, longitude: 39.8261818 };
// Degrees clockwise from true north towards the Kaaba (great circle).
export function qiblaBearing(point: { latitude: number; longitude: number }) {
  return Qibla(new Coordinates(point.latitude, point.longitude));
}
const POINTS = [
  "north",
  "northeast",
  "east",
  "southeast",
  "south",
  "southwest",
  "west",
  "northwest",
];
// The nearest of the eight compass points, for words beside the degrees.
export function compassPoint(degrees: number) {
  return POINTS[Math.round((((degrees % 360) + 360) % 360) / 45) % 8];
}
export function badges(
  records: RecordItem[],
  today: string,
  circles: Circle[] = [],
) {
  const total = new Set(records.map((r) => r.date + r.prayer)).size,
    full = [...new Set(records.map((r) => r.date))].filter(
      (d) => countDay(records, d) === 5,
    ).length;
  let loggedRun = 0,
    day = countDay(records, today) > 0 ? today : shiftDate(today, -1);
  while (countDay(records, day) > 0) {
    loggedRun++;
    day = shiftDate(day, -1);
  }
  const unity = circles.some(
    (c) =>
      c.members.length > 1 &&
      [...new Set(c.members[0].records.map((r) => r.date))].some((day) =>
        c.members.every((m) => countDay(m.records, day) === 5),
      ),
  );
  const bestRun = (prayer?: Prayer, any = false) => {
    const days = [...new Set(records.map((r) => r.date))].sort();
    let best = 0,
      run = 0,
      prev = "";
    for (const d of days) {
      const valid =
        any ||
        (prayer
          ? records.some((r) => r.date === d && r.prayer === prayer)
          : countDay(records, d) === 5);
      run = valid ? (prev === shiftDate(d, -1) ? run + 1 : 1) : 0;
      best = Math.max(best, run);
      prev = d;
    }
    return best;
  };
  const progress = (need: number, prayer?: Prayer) =>
    bestRun(prayer) >= need ? need : streak(records, today, prayer);
  return [
    {
      id: "first",
      name: "First Step",
      desc: "Record your very first prayer. Every journey begins somewhere.",
      have: total,
      need: 1,
      unit: "prayer",
      med: "medGold",
      glyph: "icoCoin",
    },
    {
      id: "full",
      name: "Full Day",
      desc: "All five prayers recorded in a single day.",
      have: full,
      need: 1,
      unit: "day",
      med: "medViolet",
      glyph: "icoDhuhr",
    },
    {
      id: "fajr7",
      name: "Fajr Riser",
      desc: "Meet the dawn with Fajr, seven days in a row.",
      have: progress(7, "fajr"),
      need: 7,
      unit: "days",
      med: "medSky",
      glyph: "icoFajr",
    },
    {
      id: "unity",
      name: "Circle Unity",
      desc: "Everyone in your circle records all five on the same day.",
      have: unity ? 1 : 0,
      need: 1,
      unit: "day",
      med: "medTeal",
      glyph: "icoMark",
    },
    {
      id: "year",
      name: "Year of Noor",
      desc: "Record at least one prayer each day for a full year.",
      have: bestRun(undefined, true) >= 365 ? 365 : loggedRun,
      need: 365,
      unit: "days",
      med: "medGold",
      glyph: "icoMaghrib",
    },
    {
      id: "week",
      name: "Steadfast",
      desc: "All five prayers, seven days running. One day at a time.",
      have: progress(7),
      need: 7,
      unit: "days",
      med: "medViolet",
      glyph: "icoFlame",
    },
    {
      id: "fifty",
      name: "Growing Light",
      desc: "Fifty prayers recorded. Small steps become a beautiful habit.",
      have: total,
      need: 50,
      unit: "prayers",
      med: "medTeal",
      glyph: "icoAsr",
    },
    {
      id: "fajr40",
      name: "Fajr 40",
      desc: "Forty consecutive mornings of Fajr.",
      have: progress(40, "fajr"),
      need: 40,
      unit: "days",
      med: "medSky",
      glyph: "icoFajr",
    },
    {
      id: "month",
      name: "Full Month",
      desc: "All five prayers recorded for thirty consecutive days.",
      have: progress(30),
      need: 30,
      unit: "days",
      med: "medGold",
      glyph: "icoIsha",
    },
    ...[5, 25, 100].map((n) => ({
      id: "total" + n,
      name: n + " Prayers",
      desc: n + " prayers recorded on your journey.",
      have: total,
      need: n,
      unit: "prayers",
      med: "medGold",
      glyph: "icoCoin",
    })),
  ];
}
