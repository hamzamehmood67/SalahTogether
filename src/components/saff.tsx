"use client";
import {
  useEffect,
  useState,
  useRef,
  useMemo,
  useSyncExternalStore,
} from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Sunrise,
  Users,
  ChartNoAxesColumnIncreasing,
  Award,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Plus,
  Check,
  X,
  MapPin,
  LocateFixed,
  ArrowRight,
  ArrowUpRight,
  Settings as SettingsIcon,
  LogOut,
  Copy,
  Bell,
  BellOff,
  Trash2,
  Share2,
  Menu,
  Mail,
  LoaderCircle,
  Heart,
  CheckCheck,
  CalendarDays,
  ArrowLeft,
  RotateCcw,
  Search,
  Download,
  Share as ShareIcon,
  SquarePlus,
  Compass,
} from "lucide-react";
import { useSaff } from "@/lib/use-saff";
import { QiblaFinder } from "@/components/qibla";
import {
  PRAYERS,
  NAMES,
  ARABIC,
  Settings,
  Gender,
  DEFAULT_SETTINGS,
  Place,
  RecordItem,
  Prayer,
  dateKey,
  shiftDate,
  weekStart,
  countDay,
  streak,
  bestStreak,
  prayerTimes,
  missedWindow,
  timeLabel,
  badges,
  methodLabel,
  METHODS,
  placeSettings,
  placeForTimezone,
  browserTimezone,
  nearestCities,
  searchCities,
  gpsPlace,
  cityInTimezone,
  clockDiffers,
  hijriDate,
} from "@/lib/domain";
import { isAuthImplicitGrantRedirectError } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import {
  PushState,
  pushState,
  enablePush,
  disablePush,
  NotificationsDeclined,
} from "@/lib/push";
import {
  installMode,
  promptInstall,
  serverInstallMode,
  subscribeInstall,
} from "@/lib/install";
import { friendlyError, UserError } from "@/lib/errors";
import {
  buildExport,
  downloadFile,
  exportFileName,
  recordsCsv,
} from "@/lib/export";
import TodayReference from "./reference/today";
import CircleReference from "./reference/circle";
import CirclesPage from "./circles-page";
import InsightsReference from "./reference/insights";
import MilestonesReference from "./reference/milestones";
import WelcomeReference from "./reference/welcome";
import type { ReferenceValues } from "./reference/types";
type Tab = "today" | "circles" | "insights" | "milestones";
const TABS = [
  { id: "today", label: "Today", icon: Sunrise },
  { id: "circles", label: "Circles", icon: Users },
  { id: "insights", label: "Insights", icon: ChartNoAxesColumnIncreasing },
  { id: "milestones", label: "Milestones", icon: Award },
] as const;
export function Art({
  id,
  size = 48,
  className = "",
}: {
  id: string;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      className={"art " + className}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
    >
      <use href={"/saff-symbols.svg#" + id} />
    </svg>
  );
}
function Medal({
  med,
  glyph,
  size = 64,
}: {
  med: string;
  glyph: string;
  size?: number;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <use href={"/saff-symbols.svg#" + med} />
      <use
        href={"/saff-symbols.svg#" + glyph}
        x="19"
        y="14"
        width="26"
        height="26"
      />
    </svg>
  );
}
function Sheet({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    const body = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.focus();
    const handle = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
      if (e.key === "Tab") {
        const els = ref.current?.querySelectorAll<HTMLElement>(
          'button,input,select,a[href],[tabindex="0"]',
        );
        if (!els?.length) return;
        const first = els[0],
          last = els[els.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", handle);
    return () => {
      document.body.style.overflow = body;
      document.removeEventListener("keydown", handle);
      previous?.focus();
    };
  }, []);
  return (
    <motion.div
      className="overlay"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={close}
    >
      <motion.div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="sheet"
        initial={{ y: 50 }}
        animate={{ y: 0 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-handle" />
        <header>
          <h2>{title}</h2>
          <button className="icon-button" onClick={close} aria-label="Close">
            <X size={20} />
          </button>
        </header>
        {children}
      </motion.div>
    </motion.div>
  );
}
// Shown in turn on the honesty check for a prayer marked after its time.
const HONESTY_REMINDERS = [
  {
    text: "O you who have believed, fear Allah and be with those who are true.",
    source: "Qur’an 9:119",
  },
  {
    text: "If anyone forgets a prayer, he should pray it when he remembers it.",
    source: "Sahih al-Bukhari 597",
  },
  {
    text: "Truthfulness leads to righteousness, and righteousness leads to Paradise.",
    source: "Sahih al-Bukhari 6094",
  },
];
const INVITE_KEY = "saff-join";
function rememberInvite(code: string) {
  const clean = code.trim().toUpperCase().slice(0, 12);
  try {
    localStorage.setItem(INVITE_KEY, clean);
  } catch {
    /* Storage may be disabled; the invite still works for this visit. */
  }
  return clean;
}
function recalledInvite() {
  try {
    return localStorage.getItem(INVITE_KEY) || "";
  } catch {
    return "";
  }
}
function forgetInvite() {
  try {
    localStorage.removeItem(INVITE_KEY);
  } catch {
    /* Nothing to forget. */
  }
}
// The character question is asked once per account on each device.
const CHARACTER_ASKED_KEY = "saff-character-asked:";
function wasAsked(key: string, user: string) {
  try {
    return !!localStorage.getItem(key + user);
  } catch {
    return true; // Without storage it could not be remembered, so never nag.
  }
}
function rememberAsked(key: string, user: string) {
  try {
    localStorage.setItem(key + user, "1");
  } catch {
    /* Nothing to remember it in. */
  }
}
// Until notifications are on, the offer returns on every visit; "Not now" lasts one visit.
const NOTIFY_LATER_KEY = "saff-notify-later:";
function notifyPostponed(user: string) {
  try {
    return !!sessionStorage.getItem(NOTIFY_LATER_KEY + user);
  } catch {
    return false;
  }
}
function postponeNotify(user: string) {
  try {
    sessionStorage.setItem(NOTIFY_LATER_KEY + user, "1");
  } catch {
    /* Without storage the offer simply returns on reload. */
  }
}
// The browser's own idea of being online, kept in step with its events.
function subscribeOnline(update: () => void) {
  window.addEventListener("online", update);
  window.addEventListener("offline", update);
  return () => {
    window.removeEventListener("online", update);
    window.removeEventListener("offline", update);
  };
}
function useOnline() {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}
// The countdown to the next prayer ticks by itself, so only it redraws each second.
function Countdown({ target }: { target: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.floor((target - now) / 1000));
  return [
    Math.floor(seconds / 3600),
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
// When the device's clock moves to another UTC offset than the saved place
// (travel), Today offers to update once; "Not now" lasts the visit for that zone.
const TRAVEL_LATER_KEY = "saff-travel-later:";
function travelPostponed(user: string, zone: string) {
  try {
    return sessionStorage.getItem(TRAVEL_LATER_KEY + user) === zone;
  } catch {
    return false;
  }
}
function postponeTravel(user: string, zone: string) {
  try {
    sessionStorage.setItem(TRAVEL_LATER_KEY + user, zone);
  } catch {
    /* Without storage the offer simply returns on reload. */
  }
}
// Each person's character; a sleepy crescent stands in until they choose.
function characterArt(gender?: Gender | null) {
  return "/avatars/" + (gender || "neutral") + ".svg";
}
// The reference screens' avatar circles take the character over the member's color.
function characterBackground(gender: Gender | null | undefined, color: string) {
  return "url(" + characterArt(gender) + ") center / cover no-repeat, " + color;
}
function CharacterChoice({
  value,
  choose,
  disabled,
}: {
  value?: Gender | null;
  choose: (gender: Gender) => void;
  disabled?: boolean;
}) {
  return (
    <div className="character-choice" role="radiogroup" aria-label="You are">
      {(["male", "female"] as const).map((gender) => (
        <button
          key={gender}
          type="button"
          role="radio"
          aria-checked={value === gender}
          disabled={disabled}
          onClick={() => choose(gender)}
        >
          <img src={characterArt(gender)} alt="" />
          {gender === "male" ? "Male" : "Female"}
        </button>
      ))}
    </div>
  );
}
// A place from the device's GPS is named "Near <city>" or "Current location".
function isGpsCity(city: string) {
  return city === "Current location" || city.startsWith("Near ");
}
// Reads the device's position once; the browser asks for permission first.
function locate(found: (place: Place) => void, failed: () => void) {
  if (!navigator.geolocation) return failed();
  navigator.geolocation.getCurrentPosition(
    (pos) => found(gpsPlace(pos.coords.latitude, pos.coords.longitude)),
    failed,
    { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 },
  );
}
// GPS first, then a search over every known city; without a search it
// suggests the cities nearest to the chosen place.
function CityPicker({
  value,
  pick,
  useGps,
}: {
  value: Pick<Settings, "city" | "latitude" | "longitude">;
  pick: (place: Place) => void;
  useGps: () => void;
}) {
  const [query, setQuery] = useState("");
  const results = query.trim() ? searchCities(query) : nearestCities(value, 5);
  return (
    <>
      <label className="city-search">
        <Search size={16} aria-hidden="true" />
        <input
          type="search"
          aria-label="Search cities"
          placeholder="Search cities"
          autoComplete="off"
          enterKeyHint="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            // Enter picks the best match instead of submitting the form.
            if (e.key !== "Enter") return;
            e.preventDefault();
            if (query.trim() && results[0]) {
              pick(results[0]);
              setQuery("");
            }
          }}
        />
      </label>
      <div className="city-list" role="radiogroup" aria-label="Prayer location">
        <button
          type="button"
          role="radio"
          aria-checked={isGpsCity(value.city)}
          onClick={useGps}
        >
          <span>
            <strong>
              {isGpsCity(value.city) ? value.city : "Use my current location"}
            </strong>
            <small>Most accurate prayer times</small>
          </span>
          {isGpsCity(value.city) ? (
            <Check size={18} />
          ) : (
            <LocateFixed size={18} />
          )}
        </button>
        {results.map((c) => (
          <button
            key={c.city}
            type="button"
            role="radio"
            aria-checked={value.city === c.city}
            onClick={() => {
              pick(c);
              setQuery("");
            }}
          >
            <span>
              <strong>{c.city}</strong>
              <small>
                {methodLabel(c.method, true)} ·{" "}
                {c.hanafi ? "Hanafi" : "Standard"} Asr
              </small>
            </span>
            {value.city === c.city && <Check size={18} />}
          </button>
        ))}
        {!results.length && (
          <p className="muted city-empty">
            No city by that name yet. Use your current location, or pick the
            closest city.
          </p>
        )}
      </div>
    </>
  );
}
export default function Saff() {
  const app = useSaff();
  const online = useOnline();
  // Settings' Install Saff entry: the browser's prompt, or the iPhone steps.
  const install = useSyncExternalStore(
    subscribeInstall,
    installMode,
    serverInstallMode,
  );
  const [installHelp, setInstallHelp] = useState(false);
  const { settings, records, circles, ready, welcome, userId } = app;
  const [tab, setTab] = useState<Tab>("today"),
    [sheet, setSheet] = useState<
      | null
      | "location"
      | "settings"
      | "create"
      | "join"
      | "invite"
      | "goal"
      | "auth"
      | "member"
      | "circle"
      | "onboarding"
      | "delete"
      | "notify"
      | "character"
      | "honesty"
      | "confirm"
      | "qibla"
    >(null),
    [now, setNow] = useState(new Date()),
    [toast, setToast] = useState(""),
    [just, setJust] = useState<string | null>(null),
    [badgeFlip, setBadgeFlip] = useState(0),
    [nudged, setNudged] = useState<Record<string, boolean>>({}),
    [pending, setPending] = useState(false),
    // Prayers whose tap is still saving ("fajr|2026-09-29"); others stay tappable.
    [saving, setSaving] = useState<string[]>([]),
    [circleId, setCircleId] = useState(""),
    [badgeId, setBadgeId] = useState("year"),
    [period, setPeriod] = useState<"week" | "month">("week"),
    [week, setWeek] = useState(""),
    [month, setMonth] = useState(""),
    [selectedDay, setSelectedDay] = useState(""),
    [memberId, setMemberId] = useState(""),
    [memberDay, setMemberDay] = useState(""),
    [email, setEmail] = useState(""),
    [formValue, setFormValue] = useState(""),
    [draft, setDraft] = useState<Settings>(settings),
    [pickedOrb, setPickedOrb] = useState<number | null>(null),
    [devicePush, setDevicePush] = useState<PushState>("off"),
    // Why turning notifications on failed; the offer stays open to try again.
    [notifyError, setNotifyError] = useState(""),
    [invited, setInvited] = useState(""),
    [skippedSetup, setSkippedSetup] = useState(false),
    [codeSent, setCodeSent] = useState(false),
    [code, setCode] = useState(""),
    // Which welcome button was tapped before sign-in: carried through setup.
    [intent, setIntent] = useState<"create" | "join" | null>(null),
    // Shown while the member-invite switch is saving; null shows the saved value.
    [invitesSaving, setInvitesSaving] = useState<boolean | null>(null),
    // The Circles tab lists every circle; "detail" shows the selected one.
    [circleView, setCircleView] = useState<"list" | "detail">("list"),
    // Each visit: check whether to offer notifications before other prompts.
    [notifyStep, setNotifyStep] = useState<"checking" | "offer" | "done">(
      "checking",
    ),
    // Then, once, accounts that have not chosen a character are asked to.
    [characterStep, setCharacterStep] = useState<"checking" | "offer" | "done">(
      "checking",
    ),
    // A destructive action waits here for an in-app confirmation.
    [confirming, setConfirming] = useState<{
      title: string;
      text: string;
      action: string;
      // The sheet to return to on Cancel, and the one to show once done.
      back: typeof sheet;
      after: typeof sheet;
      act: () => Promise<void>;
    } | null>(null),
    // The device's timezone, while it is offered to replace the saved place.
    [travel, setTravel] = useState<{ zone: string; place?: Place } | null>(
      null,
    ),
    // A prayer marked after its time waits here for the honesty check.
    [late, setLate] = useState<{
      prayer: Prayer;
      day: string;
      reminder: number;
    } | null>(null);
  const invitePrompted = useRef(false),
    lateCount = useRef(0),
    savingNow = useRef(new Set<string>());
  useEffect(() => {
    setSheet(null);
    setNudged({});
    setCircleId("");
    setNotifyStep("checking");
    setCharacterStep("checking");
  }, [userId]);
  useEffect(() => {
    if (notifyStep !== "checking" || !ready || !userId || welcome) return;
    // Reminders need a prayer location, so the offer follows first-run setup.
    if (!settings.onboarded && !skippedSetup) return;
    if (
      !supabase ||
      !process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ||
      notifyPostponed(userId)
    ) {
      setNotifyStep("done");
      return;
    }
    let active = true;
    // Any device that could receive push but is not set up for this account,
    // including one where notifications were blocked (it explains how to allow them)
    // and an iPhone browser tab (it explains adding Saff to the Home Screen).
    pushState(supabase)
      .then((state) => {
        if (!active) return;
        setDevicePush(state);
        setNotifyError("");
        setNotifyStep(
          state === "off" || state === "blocked" || state === "install"
            ? "offer"
            : "done",
        );
      })
      .catch(() => active && setNotifyStep("done"));
    return () => {
      active = false;
    };
  }, [notifyStep, ready, userId, welcome, settings.onboarded, skippedSetup]);
  useEffect(() => {
    if (notifyStep === "offer" && !sheet) setSheet("notify");
  }, [notifyStep, sheet]);
  useEffect(() => {
    if (characterStep !== "checking" || notifyStep !== "done" || !userId)
      return;
    // New accounts choose during setup, so only finished setups are asked.
    setCharacterStep(
      settings.onboarded &&
        !settings.gender &&
        !wasAsked(CHARACTER_ASKED_KEY, userId)
        ? "offer"
        : "done",
    );
  }, [characterStep, notifyStep, userId, settings.onboarded, settings.gender]);
  useEffect(() => {
    if (characterStep === "offer" && !sheet) setSheet("character");
  }, [characterStep, sheet]);
  useEffect(() => {
    if (!welcome) setSheet((current) => (current === "auth" ? null : current));
  }, [welcome]);
  useEffect(() => {
    // An invite link (/join/CODE → /?join=CODE) is kept until the visitor is signed in and set up.
    const params = new URLSearchParams(window.location.search);
    const code = params.get("join");
    if (code) {
      params.delete("join");
      const query = params.toString();
      window.history.replaceState(
        null,
        "",
        window.location.pathname +
          (query ? "?" + query : "") +
          window.location.hash,
      );
    }
    const pending = code ? rememberInvite(code) : recalledInvite();
    if (pending) setInvited(pending);
  }, []);
  useEffect(() => {
    // An emailed link that expired or was already used (mail scanners open links too) lands here with the error in the URL.
    if (!supabase) return;
    const client = supabase;
    let active = true;
    void client.auth.initialize().then(async ({ error }) => {
      if (!active || !isAuthImplicitGrantRedirectError(error)) return;
      const url = new URL(window.location.href);
      for (const key of ["error", "error_code", "error_description"])
        url.searchParams.delete(key);
      if (/(^#|&)error/.test(url.hash)) url.hash = "";
      window.history.replaceState(window.history.state, "", url);
      // A stale link must not disturb a device that is already signed in.
      const { data } = await client.auth.getSession();
      if (!active || data.session) return;
      notify(
        error.details?.code === "otp_expired"
          ? "That sign-in link has expired or was already used. Enter your email for a new code."
          : "That sign-in link didn’t work. Enter your email for a new code.",
      );
      open("auth");
    });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!welcome && userId && !settings.onboarded) {
      // Untouched defaults start from the device's timezone instead of Lahore.
      const untouched =
        settings.city === DEFAULT_SETTINGS.city &&
        settings.latitude === DEFAULT_SETTINGS.latitude &&
        settings.longitude === DEFAULT_SETTINGS.longitude;
      setDraft({
        ...settings,
        ...(untouched
          ? placeSettings(placeForTimezone(browserTimezone()))
          : {}),
        name: settings.name === DEFAULT_SETTINGS.name ? "" : settings.name,
      });
      setSheet((current) => current ?? "onboarding");
    }
  }, [welcome, userId, settings.onboarded]);
  useEffect(() => {
    if (!ready || !invited || sheet) return;
    if (!userId) {
      // Ask once; closing the sign-in sheet must not reopen it.
      if (!invitePrompted.current) setSheet("auth");
      invitePrompted.current = true;
      return;
    }
    if (welcome || (!settings.onboarded && !skippedSetup)) return;
    if (characterStep !== "done") return;
    forgetInvite();
    setInvited("");
    setFormValue(invited);
    setSheet("join");
  }, [
    ready,
    invited,
    sheet,
    userId,
    welcome,
    settings.onboarded,
    skippedSetup,
    characterStep,
  ]);
  useEffect(() => {
    if (!ready || !intent || sheet || !userId || welcome) return;
    if (!settings.onboarded && !skippedSetup) return;
    if (characterStep !== "done") return;
    setIntent(null);
    // A pending invite link already opens the join sheet with its code.
    if (!invited) open(intent);
  }, [
    ready,
    intent,
    sheet,
    userId,
    welcome,
    settings.onboarded,
    skippedSetup,
    invited,
    characterStep,
  ]);
  useEffect(() => {
    if (!ready || !userId || welcome || (!settings.onboarded && !skippedSetup))
      return setTravel(null);
    const zone = browserTimezone();
    setTravel(
      clockDiffers(settings.timezone, zone) && !travelPostponed(userId, zone)
        ? { zone, place: cityInTimezone(zone) }
        : null,
    );
  }, [
    ready,
    userId,
    welcome,
    settings.onboarded,
    skippedSetup,
    settings.timezone,
  ]);
  function moveTo(place: Place) {
    run(async () => {
      await app.saveSettings({ ...settings, ...placeSettings(place) });
      setTravel(null);
      notify("Prayer times set for " + place.city.replace(/^Near /, "near "));
    });
  }
  const today = dateKey(now, settings.timezone);
  const times = useMemo(() => prayerTimes(settings, today), [settings, today]);
  const done = countDay(records, today);
  const currentIndex = PRAYERS.reduce(
    (a, p, i) => (now >= times[p] ? i : a),
    -1,
  );
  const nextIndex = PRAYERS.findIndex((p) => times[p] > now);
  const nextPrayer =
    nextIndex < 0
      ? prayerTimes(settings, shiftDate(today, 1)).fajr
      : times[PRAYERS[nextIndex]];
  const circle = circles.find((c) => c.id === circleId) || circles[0];
  const allBadges = useMemo(
    () => badges(records, today, circles),
    [records, today, circles],
  );
  const selectedBadge = allBadges.find((b) => b.id === badgeId) || allBadges[0];
  const earned = allBadges.filter((b) => b.have >= b.need).length;
  useEffect(() => {
    // Prayer times fall on whole minutes, so the rest of the screen only needs
    // the clock at each minute's turn (the countdown keeps its own seconds).
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      clearTimeout(timer);
      const at = new Date();
      setNow(at);
      timer = setTimeout(tick, 60000 - (at.getTime() % 60000) + 50);
    };
    const wake = () => {
      if (document.visibilityState === "visible") tick();
    };
    tick();
    document.addEventListener("visibilitychange", wake);
    if ("serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
    };
  }, []);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(""), 4000);
      return () => clearTimeout(t);
    }
  }, [toast]);
  useEffect(() => {
    if (app.error) setToast(app.error);
  }, [app.error]);
  useEffect(() => {
    if (sheet !== "location") return;
    const previous = document.activeElement as HTMLElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const dialog = document.querySelector<HTMLElement>(
      ".reference-location-overlay [role=dialog]",
    );
    dialog?.focus();
    const handle = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSheet(null);
      if (e.key !== "Tab" || !dialog) return;
      const elements = dialog.querySelectorAll<HTMLElement>(
        "button,a[href],input,select,[tabindex='0']",
      );
      if (!elements.length) return;
      const first = elements[0],
        last = elements[elements.length - 1];
      if (
        e.shiftKey &&
        (document.activeElement === first || document.activeElement === dialog)
      ) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handle);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", handle);
      previous?.focus();
    };
  }, [sheet]);
  function notify(message: string) {
    setToast(message);
  }
  async function run(fn: () => Promise<void>) {
    setPending(true);
    try {
      await fn();
    } catch (e) {
      notify(friendlyError(e, { online: navigator.onLine }));
    } finally {
      setPending(false);
    }
  }
  // Settings → Download my data: your own data only, saved on this device.
  function downloadData(kind: "json" | "csv") {
    try {
      if (!userId) throw new UserError("Please sign in to continue.");
      const name = exportFileName(settings.timezone, kind);
      if (kind === "csv")
        downloadFile(name, recordsCsv(records), "text/csv;charset=utf-8");
      else
        downloadFile(
          name,
          JSON.stringify(
            buildExport({ userId, settings, records, circles }),
            null,
            2,
          ),
          "application/json",
        );
      notify("Your data is downloading.");
    } catch (e) {
      notify(friendlyError(e));
    }
  }
  async function toggle(prayer: Prayer, day = today) {
    if (savingNow.current.has(prayer + "|" + day)) return;
    // Marking a prayer after its time asks first; unmarking never does.
    if (
      !records.some((r) => r.date === day && r.prayer === prayer) &&
      missedWindow(settings, prayer, day, new Date())
    ) {
      setLate({
        prayer,
        day,
        reminder: lateCount.current++ % HONESTY_REMINDERS.length,
      });
      setSheet("honesty");
      return;
    }
    await record(prayer, day);
  }
  async function record(prayer: Prayer, day: string) {
    // A second tap on the same prayer waits; taps on other prayers save alongside.
    const key = prayer + "|" + day;
    if (savingNow.current.has(key)) return;
    savingNow.current.add(key);
    setSaving([...savingNow.current]);
    try {
      const added = await app.toggle(prayer, day);
      if (added) {
        setJust(prayer);
        setTimeout(() => setJust(null), 900);
      }
      notify(
        added
          ? countDay(records, day) === 4
            ? "All five. A beautiful day, one prayer at a time."
            : NAMES[PRAYERS.indexOf(prayer)] +
              " recorded. " +
              (circles.length
                ? "Your circle can see it."
                : "A small step, kept steadily.")
          : "Prayer unmarked.",
      );
    } catch (e) {
      notify(friendlyError(e, { online: navigator.onLine }));
    } finally {
      savingNow.current.delete(key);
      setSaving([...savingNow.current]);
    }
  }
  function navigate(next: Tab) {
    setTab(next);
    if (next === "circles") setCircleView("list");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  async function sendCode() {
    if (!supabase)
      throw new UserError(
        "Sign-in is temporarily unavailable. Please try again later.",
      );
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin },
    });
    if (!error) return;
    // Supabase limits how often one address can be sent a code.
    const wait = error.message.match(/after (\d+) seconds?/i);
    if (wait)
      throw new UserError(
        `Please wait ${wait[1]} seconds before asking for another code. The last one still works.`,
      );
    if (/rate limit/i.test(error.message))
      throw new UserError(
        "Too many codes were sent just now. Please try again in a few minutes.",
      );
    if (/email address|invalid format|validate email/i.test(error.message))
      throw new UserError("Please check your email address and try again.");
    throw error;
  }
  function finishCharacter() {
    if (userId) rememberAsked(CHARACTER_ASKED_KEY, userId);
    setCharacterStep("done");
    setSheet(null);
  }
  function finishNotify() {
    if (userId) postponeNotify(userId);
    setNotifyStep("done");
    setSheet(null);
  }
  async function turnOnNotifications() {
    if (!supabase) return;
    setNotifyError("");
    try {
      // Asks the browser first, inside the tap, then registers this device.
      await enablePush(supabase);
      // A registered device alone sends nothing: reminders and nudges are account settings.
      await app.saveSettings({ ...settings, reminders: true, nudges: true });
    } catch (e) {
      // Saying no in the browser's prompt rests the offer for this visit.
      if (e instanceof NotificationsDeclined) {
        finishNotify();
        notify(e.message);
        return;
      }
      // Anything else (offline, say) can be tried again from the same sheet.
      setNotifyError(friendlyError(e, { online: navigator.onLine }));
      return;
    }
    setDevicePush("on");
    finishNotify();
    notify("Reminders are on. You can change this in Settings.");
  }
  function confirmFirst(request: NonNullable<typeof confirming>) {
    setConfirming(request);
    setSheet("confirm");
  }
  function open(type: typeof sheet) {
    setDraft(settings);
    setFormValue("");
    if (type === "auth") {
      setCodeSent(false);
      setCode("");
    }
    setSheet(type);
    if (type === "settings" && supabase)
      pushState(supabase)
        .then(setDevicePush)
        .catch(() => setDevicePush("off"));
  }
  const inviteLink =
    circle?.code && typeof window !== "undefined"
      ? window.location.origin + "/join/" + circle.code
      : "";
  async function shareInvite() {
    if (!circle?.code) return false;
    if (!navigator.share) return false;
    try {
      await navigator.share({
        title: "Join " + circle.name + " on Saff",
        text: `Join our prayer circle “${circle.name}” on Saff. Invite code: ${circle.code}`,
        url: inviteLink,
      });
    } catch (e) {
      // Dismissing the share sheet is not an error.
      if ((e as Error).name !== "AbortError") throw e;
    }
    return true;
  }
  async function invite() {
    try {
      if (await shareInvite()) return;
    } catch {
      /* Fall back to the invite sheet below. */
    }
    open("invite");
  }
  // Insights shows one week (Monday to Sunday) or one month at a time.
  const selectedMonth = month || today.slice(0, 7);
  const [yearNum, monthNum] = selectedMonth.split("-").map(Number);
  const daysInMonth = new Date(yearNum, monthNum, 0).getDate();
  const thisWeek = weekStart(today);
  const selectedWeek = week || thisWeek;
  const periodDays =
    period === "week"
      ? Array.from({ length: 7 }, (_, i) => shiftDate(selectedWeek, i))
      : Array.from(
          { length: daysInMonth },
          (_, i) => selectedMonth + "-" + String(i + 1).padStart(2, "0"),
        );
  const inPeriod = new Set(periodDays);
  const periodRecords = records.filter((r) => inPeriod.has(r.date));
  const pickedDay = inPeriod.has(selectedDay)
    ? selectedDay
    : inPeriod.has(today)
      ? today
      : periodDays[0];
  const periodLabel =
    period === "week"
      ? new Intl.DateTimeFormat("en-GB", {
          day: "numeric",
          month: "short",
          year:
            selectedWeek.slice(0, 4) === today.slice(0, 4)
              ? undefined
              : "numeric",
          timeZone: "UTC",
        }).formatRange(
          new Date(selectedWeek + "T12:00:00Z"),
          new Date(shiftDate(selectedWeek, 6) + "T12:00:00Z"),
        )
      : new Date(yearNum, monthNum - 1, 1).toLocaleDateString("en-US", {
          month: "long",
          year: "numeric",
        });
  const closedDays = periodDays.filter((d) => d < today);
  const fullDays = closedDays.filter((d) => countDay(records, d) === 5).length;
  function changeMonth(n: number) {
    const d = new Date(yearNum, monthNum - 1 + n, 1);
    setMonth(d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"));
    setSelectedDay("");
  }
  function changeWeek(n: number) {
    setWeek(shiftDate(selectedWeek, n * 7));
    setSelectedDay("");
  }
  // Switching between week and month keeps the picked day in view.
  function showPeriod(next: "week" | "month") {
    setPeriod(next);
    setWeek(weekStart(pickedDay));
    setMonth(pickedDay.slice(0, 7));
    setSelectedDay(pickedDay);
  }
  const circleMonthTotal =
    circle?.members.reduce(
      (n, m) =>
        n +
        m.records.filter((r) => r.date.startsWith(today.slice(0, 7))).length,
      0,
    ) || 0;
  function groupGoal() {
    return circle ? (
      <div className="group-goal">
        <Art id="icoMark" size={48} />
        <div className="grow">
          <div className="between">
            <strong>
              Circle goal ·{" "}
              {now.toLocaleDateString("en-US", {
                month: "long",
                timeZone: settings.timezone,
              })}
            </strong>
            <span>
              {circleMonthTotal} / {circle.goal}
            </span>
          </div>
          <div className="track mint">
            <span
              style={{
                width:
                  Math.min(100, (circleMonthTotal / circle.goal) * 100) + "%",
              }}
            />
          </div>
          <small>
            {circle.name} · {Math.max(0, circle.goal - circleMonthTotal)}{" "}
            prayers together to go
          </small>
        </div>
      </div>
    ) : null;
  }
  const currentName = NAMES[Math.max(0, currentIndex)];
  const viewedMember = circle?.members.find((m) => m.id === memberId);
  const viewedDate = memberDay || viewedMember?.localDate || today;
  const avatarColors = [
    ["#F5B942", "#1A1400"],
    ["#FF9DBB", "#3A0F1F"],
    ["#7CC4FF", "#06243D"],
    ["#B79CFF", "#1E0F45"],
    ["#7CF2C6", "#06301F"],
    ["#FFC89A", "#3D1C00"],
  ];
  const activePrayer = PRAYERS[Math.max(0, currentIndex)];
  const orbDescriptions = [
    "dawn, before sunrise",
    "just after midday",
    "late afternoon",
    "right after sunset",
    "nightfall",
  ];
  const milestonePct = Math.round(
    Math.min(1, selectedBadge.have / selectedBadge.need) * 100,
  );
  const milestoneLeft = Math.max(0, selectedBadge.need - selectedBadge.have);
  const isEarned = selectedBadge.have >= selectedBadge.need;
  // Without an Islamic calendar in this browser, Today falls back to the
  // Gregorian day and month after the weekday.
  const todayLabel =
    hijriDate(today) ||
    now.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      timeZone: settings.timezone,
    });
  const firstYearMonth = new Date(
    Number(today.slice(0, 4)),
    Number(today.slice(5, 7)) - 12,
    1,
  );
  const firstYearKey =
    firstYearMonth.getFullYear() +
    "-" +
    String(firstYearMonth.getMonth() + 1).padStart(2, "0");
  const firstWeek = weekStart(firstYearKey + "-01");
  const referenceValues: ReferenceValues = {
    name: settings.name,
    me: characterBackground(settings.gender, "#F5B942"),
    toast: sheet ? null : toast,
    goToday: () => navigate("today"),
    goCircles: () => navigate("circles"),
    goInsights: () => navigate("insights"),
    goMilestones: () => navigate("milestones"),
    startCircle: () => {
      if (userId) return open("create");
      setIntent("create");
      open("auth");
    },
    joinCircle: () => {
      if (userId) return open("join");
      setIntent("join");
      open("auth");
    },
    orbs: PRAYERS.map((p, i) => ({
      x: [35, 87, 167, 247, 299][i],
      y: [194, 127, 102, 127, 194][i],
      icon: "#ico" + NAMES[i],
      name: NAMES[i],
      sel: pickedOrb === i,
      cls: "orb" + (pickedOrb === i ? " sel" : ""),
      delay: 0.35 + i * 0.1 + "s",
      fdelay: -i * 0.9 + "s",
      pick: () => setPickedOrb(pickedOrb === i ? null : i),
    })),
    picked: pickedOrb !== null,
    notPicked: pickedOrb === null,
    cap:
      pickedOrb === null
        ? {}
        : {
            name: NAMES[pickedOrb],
            ar: ARABIC[pickedOrb],
            sub: orbDescriptions[pickedOrb],
          },
    streak: streak(records, today),
    streakLabel: streak(records, today) + "-day streak of all five prayers",
    // The template's date slot also carries the Qibla button; globals.css
    // lays both out in the location row (see .today-date and .qibla-open).
    hijriDate: (
      <>
        <span className="today-date">
          {now.toLocaleDateString("en-US", {
            weekday: "short",
            timeZone: settings.timezone,
          }) +
            " · " +
            todayLabel}
        </span>
        <button
          className="qibla-open"
          onClick={() => open("qibla")}
          aria-label="Qibla direction"
        >
          <span>
            <Compass size={15} aria-hidden="true" />
            Qibla
          </span>
        </button>
      </>
    ),
    city: {
      name: settings.city,
      asr: timeLabel(times.asr, settings.timezone),
      method: methodLabel(settings.method),
      madhab: settings.hanafi ? "Hanafi" : "Standard",
    },
    currentName,
    currentArabic: ARABIC[Math.max(0, currentIndex)],
    currentIcon: "#ico" + currentName,
    currentLabel:
      currentIndex < 0
        ? "COMING UP"
        : "NOW · SINCE " + timeLabel(times[activePrayer], settings.timezone),
    nextName: NAMES[nextIndex < 0 ? 0 : nextIndex],
    countdown: <Countdown target={nextPrayer.getTime()} />,
    pct:
      currentIndex < 0
        ? 0
        : Math.max(
            0,
            Math.min(
              100,
              ((now.getTime() - times[activePrayer].getTime()) /
                (nextPrayer.getTime() - times[activePrayer].getTime())) *
                100,
            ),
          ),
    doneCount: done,
    segs: PRAYERS.map((p) => ({
      cls:
        "seg" +
        (records.some((r) => r.date === today && r.prayer === p) ? " on" : ""),
    })),
    prayers: PRAYERS.map((p, i) => {
      const complete = records.some((r) => r.date === today && r.prayer === p),
        later = times[p] > now,
        active = currentIndex === i && !complete;
      return {
        name: NAMES[i],
        ar: ARABIC[i],
        icon: "#ico" + NAMES[i],
        time: timeLabel(times[p], settings.timezone),
        cls:
          "prow" +
          (complete ? " done" : "") +
          (active ? " now" : "") +
          (later ? " later" : "") +
          (just === p ? " just" : ""),
        done: complete,
        open: !complete && !later,
        later,
        disabled: later || saving.includes(p + "|" + today),
        pressed: complete,
        status: complete
          ? "Prayed"
          : active
            ? "Tap once you’ve prayed"
            : later
              ? "Upcoming"
              : "Not logged — tap to add",
        statusColor: complete ? "#F5B942" : active ? "#FFD27A" : "#A7ADCF",
        label:
          NAMES[i] +
          (complete
            ? ", recorded, tap to undo"
            : later
              ? ", upcoming"
              : ", mark as prayed"),
        delay: 0.18 + i * 0.07 + "s",
        onTap: () => toggle(p),
      };
    }),
    sheetOpen: sheet === "location",
    openSheet: () => open("location"),
    closeSheet: () => setSheet(null),
    settings: () => open("settings"),
    useGps: () =>
      locate(
        (place) =>
          run(async () => {
            await app.saveSettings({ ...settings, ...placeSettings(place) });
            setSheet(null);
            notify(
              "Prayer times set for " +
                place.city.replace(/^Near /, "near ") +
                " · " +
                methodLabel(place.method, true),
            );
          }),
        () => notify("Location unavailable. Choose a city below."),
      ),
    // The cities nearest the saved place; Settings searches all of them.
    cities: nearestCities(settings, 6).map((c) => {
      const t = prayerTimes({ ...settings, ...placeSettings(c) }, today);
      return {
        name: c.city,
        fajr: timeLabel(t.fajr, c.timezone),
        maghrib: timeLabel(t.maghrib, c.timezone),
        sel: settings.city === c.city,
        pick: () =>
          run(async () => {
            await app.saveSettings({ ...settings, ...placeSettings(c) });
            setSheet(null);
            notify("Prayer times set for " + c.city);
          }),
      };
    }),
    circleName: circle?.name || "Start your circle",
    circleSummary: circle
      ? circle.members.filter((m) =>
          m.records.some(
            (r) =>
              r.date === (m.localDate || today) && r.prayer === activePrayer,
          ),
        ).length +
        " of " +
        circle.members.length +
        " prayed " +
        currentName
      : "A little encouragement, together",
    avatars: (circle?.members.slice(0, 4) || [])
      .map((m, i) => ({
        initials: "",
        bg: characterBackground(m.gender, avatarColors[i][0]),
        fg: avatarColors[i][1],
        z: 4 - i,
        margin: i ? -8 : 0,
        cls:
          "av" +
          (m.records.some((r) => r.date === today && r.prayer === activePrayer)
            ? " on"
            : "") +
          (m.id === userId && just === activePrayer ? " pop" : ""),
      }))
      .concat(
        circle && circle.members.length > 4
          ? [
              {
                initials: "+" + (circle.members.length - 4),
                bg: "#262B5C",
                fg: "#F6F2E9",
                z: 0,
                margin: -8,
                cls: "av",
              },
            ]
          : [],
      ),
    circleSubtitle: circle
      ? circle.members.length + " members · " + currentName + " time now"
      : "Create a circle or join with an invite",
    manageCircles: () => open("circle"),
    goBack: () => setCircleView("list"),
    invite: () => (circle ? invite() : open("create")),
    keptToday:
      circle?.members.reduce(
        (sum, m) => sum + countDay(m.records, m.localDate || today),
        0,
      ) || 0,
    dueToday: (circle?.members.length || 0) * Math.max(0, currentIndex + 1),
    openText: circle
      ? circle.members.filter(
          (m) =>
            !m.records.some(
              (r) =>
                r.date === (m.localDate || today) && r.prayer === activePrayer,
            ),
        ).length +
        " of you still have " +
        currentName +
        " open"
      : "Bring your family or friends together",
    pills: PRAYERS.map((p, i) => ({
      icon: "#ico" + NAMES[i],
      val:
        i > currentIndex
          ? timeLabel(times[p], settings.timezone).replace(/ [AP]M/, "")
          : (circle?.members.filter((m) =>
              m.records.some(
                (r) => r.date === (m.localDate || today) && r.prayer === p,
              ),
            ).length || 0) +
            "/" +
            (circle?.members.length || 0),
      color: i > currentIndex ? "#A7ADCF" : "#F5B942",
    })),
    members: (circle?.members || []).map((m, i) => {
      const day = m.localDate || today,
        recorded = m.records.some(
          (r) => r.date === day && r.prayer === activePrayer,
        );
      return {
        name: m.name,
        init: "",
        bg: characterBackground(m.gender, avatarColors[i % 6][0]),
        fg: avatarColors[i % 6][1],
        isYou: m.id === userId,
        streak: streak(m.records, day),
        delay: 0.16 + i * 0.05 + "s",
        dots: PRAYERS.map((p, j) => ({
          cls:
            "dot " +
            (m.records.some((r) => r.date === day && r.prayer === p)
              ? "d"
              : j > currentIndex
                ? "u"
                : "p"),
        })),
        dotsLabel: PRAYERS.map(
          (p, j) =>
            NAMES[j] +
            (m.records.some((r) => r.date === day && r.prayer === p)
              ? " prayed"
              : " not logged"),
        ).join(", "),
        canNudge: m.id !== userId && m.nudges && !recorded && currentIndex >= 0,
        prayedNow: recorded,
        nudged: !!nudged[m.id + day + activePrayer],
        nudgeCls: "nudge" + (nudged[m.id + day + activePrayer] ? " sent" : ""),
        nudgeText: nudged[m.id + day + activePrayer] ? "Nudged" : "Nudge",
        nudgeLabel: "Send " + m.name + " a gentle reminder for " + currentName,
        onNudge: () =>
          run(async () => {
            await app.nudge(m.id, activePrayer);
            setNudged((v) => ({ ...v, [m.id + day + activePrayer]: true }));
            notify("Gentle reminder queued for " + m.name);
          }),
        inspect: () => {
          setMemberId(m.id);
          setMemberDay(day);
          setSheet("member");
        },
      };
    }),
    week: Array.from({ length: 7 }, (_, i) => {
      const day = shiftDate(today, i - 6);
      return {
        l: new Date(day + "T12:00:00").toLocaleDateString("en-US", {
          weekday: "narrow",
        }),
        delay: 0.55 + i * 0.05 + "s",
        color: i === 6 ? "#F5B942" : "#A7ADCF",
        segs: PRAYERS.map((p) => {
          const amount =
            circle?.members.filter((m) =>
              m.records.some((r) => r.date === day && r.prayer === p),
            ).length || 0;
          return (
            "bseg" +
            (amount
              ? " l" +
                Math.max(
                  1,
                  Math.round((amount / (circle?.members.length || 1)) * 4),
                )
              : "")
          );
        }),
      };
    }),
    yearLine:
      new Set(records.map((r) => r.date)).size +
      " days logged · " +
      records.length.toLocaleString() +
      " prayers",
    periods: (["week", "month"] as const).map((p) => ({
      label: p === "week" ? "Week" : "Month",
      sel: period === p,
      pick: () => showPeriod(p),
    })),
    monthName: periodLabel,
    monthNote: inPeriod.has(today)
      ? "This " + period + " · so far"
      : "Tap any bar for that day",
    previousLabel: "Previous " + period,
    nextLabel: "Next " + period,
    prev: () => (period === "week" ? changeWeek(-1) : changeMonth(-1)),
    next: () => (period === "week" ? changeWeek(1) : changeMonth(1)),
    atStart:
      period === "week"
        ? selectedWeek <= firstWeek
        : selectedMonth <= firstYearKey,
    atEnd:
      period === "week"
        ? selectedWeek >= thisWeek
        : selectedMonth >= today.slice(0, 7),
    kept: periodRecords.length,
    due:
      closedDays.length * 5 +
      (inPeriod.has(today) ? Math.max(0, currentIndex + 1) : 0),
    full: fullDays,
    best: bestStreak(periodRecords),
    avg: closedDays.length
      ? (
          closedDays.reduce((n, d) => n + countDay(records, d), 0) /
          closedDays.length
        ).toFixed(1)
      : "0",
    bars: periodDays.map((day, i) => {
      const n = countDay(records, day);
      return {
        cls:
          "bar" +
          (period === "week" ? " wk" : "") +
          (pickedDay === day ? " sel" : ""),
        future: day > today,
        sel: pickedDay === day,
        lv: day > today ? "lf" : day === today ? "lt" : "l" + n,
        h: Math.max(4, Math.round((n / 5) * 112)),
        lab:
          period === "week"
            ? new Date(day + "T12:00:00Z").toLocaleDateString("en-GB", {
                weekday: "short",
                timeZone: "UTC",
              })
            : i === 0 || (i + 1) % 7 === 1
              ? String(i + 1)
              : "",
        label: day + ": " + n + " of 5 prayers",
        pick: () => setSelectedDay(day),
      };
    }),
    dayTitle: new Date(pickedDay + "T12:00:00").toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
    }),
    daySub:
      countDay(records, pickedDay) === 5
        ? "All five prayed"
        : countDay(records, pickedDay) + " of 5 prayed",
    dayColor:
      pickedDay === today
        ? "#7CF2C6"
        : countDay(records, pickedDay) === 5
          ? "#F5B942"
          : "#A7ADCF",
    dayIcons: PRAYERS.map((p, i) => ({
      icon: "#ico" + NAMES[i],
      cls:
        "pi " +
        (records.some((r) => r.date === pickedDay && r.prayer === p)
          ? "on"
          : "off"),
      label:
        NAMES[i] +
        (records.some((r) => r.date === pickedDay && r.prayer === p)
          ? " prayed"
          : " not logged"),
      onKeyDown: (e: { key: string; preventDefault: () => void }) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          if (pickedDay <= today && (pickedDay !== today || times[p] <= now))
            toggle(p, pickedDay);
        }
      },
      toggle: () => {
        if (pickedDay <= today && (pickedDay !== today || times[p] <= now))
          toggle(p, pickedDay);
      },
    })),
    year: Array.from({ length: 12 }, (_, i) => {
      const d = new Date(
          Number(today.slice(0, 4)),
          Number(today.slice(5, 7)) - 12 + i,
          1,
        ),
        key = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"),
        length = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      return {
        s: d.toLocaleDateString("en-US", { month: "short" }),
        sel: period === "month" && key === selectedMonth,
        cls:
          "yrow" + (period === "month" && key === selectedMonth ? " sel" : ""),
        label: d.toLocaleDateString("en-US", {
          month: "long",
          year: "numeric",
        }),
        // A month picked from the year opens in the month view.
        pick: () => {
          setPeriod("month");
          setMonth(key);
          setSelectedDay("");
        },
        cells: Array.from({ length: 31 }, (_, j) => {
          const day = key + "-" + String(j + 1).padStart(2, "0");
          return (
            "cell " +
            (j >= length
              ? "ln"
              : day > today
                ? "lf"
                : day === today
                  ? "lt"
                  : "l" + countDay(records, day))
          );
        }),
      };
    }),
    badges: allBadges.slice(0, 9).map((b, i) => ({
      name: b.name,
      med: "#" + b.med,
      glyph: "#" + b.glyph,
      cls:
        "bdg" +
        (b.have >= b.need ? "" : " locked") +
        (badgeId === b.id ? " sel" : ""),
      selected: badgeId === b.id,
      label:
        b.name +
        ", " +
        (b.have >= b.need ? "earned" : b.have + " of " + b.need + " " + b.unit),
      sub: b.have >= b.need ? "Earned" : b.have + "/" + b.need,
      subColor: b.have >= b.need ? "#F5B942" : "#A7ADCF",
      delay: 0.16 + i * 0.05 + "s",
      pick: () => {
        setBadgeId(b.id);
        setBadgeFlip((n) => n + 1);
      },
    })),
    sel: {
      ...selectedBadge,
      med: "#" + selectedBadge.med,
      glyph: "#" + selectedBadge.glyph,
      pct: milestonePct,
      have: Math.min(selectedBadge.have, selectedBadge.need),
      tag: isEarned
        ? "UNLOCKED"
        : milestoneLeft === 1 && selectedBadge.unit === "days"
          ? "1 DAY TO GO — TOMORROW!"
          : "NEXT UP · " +
            milestoneLeft +
            " " +
            selectedBadge.unit.toUpperCase() +
            " TO GO",
      tagBg: isEarned ? "rgba(245,185,66,0.2)" : "rgba(124,242,198,0.16)",
      tagFg: isEarned ? "#F5B942" : "#7CF2C6",
    },
    ringOff: (314.16 * (1 - milestonePct / 100)).toFixed(1),
    celeCls: badgeFlip === 0 ? "" : badgeFlip % 2 ? "cele" : "cele2",
    earnedCount: allBadges.slice(0, 9).filter((b) => b.have >= b.need).length,
    totalCount: 9,
    share: () =>
      run(async () => {
        const text = `My Saff journey: ${selectedBadge.name} — ${Math.min(selectedBadge.have, selectedBadge.need)} of ${selectedBadge.need} ${selectedBadge.unit}.`;
        if (navigator.share)
          await navigator
            .share({
              title: "Saff · " + selectedBadge.name,
              text,
            })
            .catch((e: Error) => {
              // Dismissing the share sheet is not an error.
              if (e.name !== "AbortError") throw e;
            });
        else {
          await navigator.clipboard.writeText(text);
          notify("Milestone copied. Share your little moment.");
        }
      }),
    goalMonth: now.toLocaleDateString("en-US", {
      month: "long",
      timeZone: settings.timezone,
    }),
    goalTotal: circleMonthTotal,
    goalTarget: circle?.goal || 0,
    goalPct: circle ? Math.min(100, (circleMonthTotal / circle.goal) * 100) : 0,
    goalCaption: circle
      ? circle.name +
        " · " +
        Math.max(0, circle.goal - circleMonthTotal) +
        " prayers together to go"
      : "Start a circle to grow together",
  };
  if (!ready)
    return (
      <div className="loading">
        <Art id="icoMark" size={80} />
        <h1>
          Saff<span className="arabic"> صفّ</span>
        </h1>
        <LoaderCircle className="spin" />
        <p>Making room in your day.</p>
      </div>
    );
  if (welcome && userId)
    return (
      <div className="loading">
        <Art id="icoMark" size={80} />
        <h1>
          {app.error ? "Unable to load your account" : "Opening your account"}
        </h1>
        {app.error ? (
          <>
            <p role="alert">{app.error}</p>
            <button
              className="primary"
              disabled={pending}
              onClick={() => run(app.retry)}
            >
              Try again
            </button>
            <button className="secondary" onClick={() => run(app.signOut)}>
              Sign out
            </button>
          </>
        ) : (
          <LoaderCircle className="spin" />
        )}
      </div>
    );
  return (
    <div className="app-shell">
      {!online && (
        <div className="offline-banner" role="status">
          You’re offline. Saff will catch up when you reconnect.
        </div>
      )}
      {!welcome && (
        <aside className="sidebar">
          <a
            className="brand"
            href="#"
            onClick={(e) => {
              e.preventDefault();
              navigate("today");
            }}
          >
            <Art id="icoMark" size={49} />
            <span>
              Saff<span className="arabic"> صفّ</span>
              <small>SALAH CIRCLES</small>
            </span>
          </a>
          <div className="sidebar-caption">A LITTLE EVERY DAY</div>
          <nav aria-label="Main navigation">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => navigate(t.id)}
                className={tab === t.id ? "active" : ""}
                aria-current={tab === t.id ? "page" : undefined}
              >
                <t.icon size={21} />
                {t.label}
                {tab === t.id && <span className="nav-dot" />}
              </button>
            ))}
          </nav>
          <div className="sidebar-bottom">
            <div className="side-note">
              <Art id="icoIsha" size={50} />
              <p>
                Small steps.
                <br />A steadier heart.
              </p>
              <small>Your journey, one prayer at a time.</small>
            </div>
            <button className="profile" onClick={() => open("settings")}>
              <img
                className="avatar gold"
                src={characterArt(settings.gender)}
                alt=""
              />
              <span>
                <strong>{settings.name}</strong>
                <small>Your personal space</small>
              </span>
              <SettingsIcon size={18} />
            </button>
          </div>
        </aside>
      )}
      <main
        className={
          welcome
            ? "welcome-main reference-main-welcome"
            : "main-content reference-main"
        }
      >
        {!welcome && (
          <div className="desktop-top">
            <span>YOUR SPACE TO GROW</span>
            <div>
              <span className="live-dot" />
              Your salah, in sync
              <button
                className="icon-button"
                onClick={() => open("settings")}
                aria-label="Open settings"
              >
                <SettingsIcon size={18} />
              </button>
            </div>
          </div>
        )}
        {welcome ? (
          <WelcomeReference v={referenceValues} />
        ) : tab === "today" ? (
          <TodayReference v={referenceValues} />
        ) : tab === "circles" && circleView === "detail" && circle ? (
          <CircleReference v={referenceValues} />
        ) : tab === "circles" ? (
          <CirclesPage
            circles={circles.map((c) => ({
              id: c.id,
              name: c.name,
              admin: c.owner === userId,
              members: c.members.length,
              // Same counts as the circle screen's "kept together" summary.
              kept: c.members.reduce(
                (sum, m) => sum + countDay(m.records, m.localDate || today),
                0,
              ),
              due: c.members.length * Math.max(0, currentIndex + 1),
            }))}
            openCircle={(id) => {
              setCircleId(id);
              setCircleView("detail");
              window.scrollTo({ top: 0 });
            }}
            openSettings={(id) => {
              setCircleId(id);
              open("circle");
            }}
            create={() => open("create")}
            join={() => open("join")}
            goToday={() => navigate("today")}
            goInsights={() => navigate("insights")}
            goMilestones={() => navigate("milestones")}
          />
        ) : tab === "insights" ? (
          <InsightsReference v={referenceValues} />
        ) : (
          <MilestonesReference v={referenceValues} />
        )}
        {welcome && (
          <button
            className="reference-solo"
            onClick={() => {
              setIntent(null);
              open("auth");
            }}
          >
            Continue individually <ArrowRight size={14} />
          </button>
        )}
      </main>
      {travel && userId && tab === "today" && !sheet && !toast && (
        <div
          className="toast travel-offer"
          role="region"
          aria-label="Update prayer location"
        >
          <MapPin size={22} aria-hidden="true" />
          <p>
            This device is on{" "}
            {travel.place?.city.split(",")[0] ??
              travel.zone.split("/").pop()?.replace(/_/g, " ")}{" "}
            time. Prayer times are still for {settings.city}.
          </p>
          <div>
            <button
              className="update"
              disabled={pending}
              onClick={() =>
                travel.place
                  ? moveTo(travel.place)
                  : locate(moveTo, () =>
                      notify("Location unavailable. Choose a city instead."),
                    )
              }
            >
              {travel.place
                ? "Update to " + travel.place.city
                : "Use my location"}
            </button>
            <button
              onClick={() => {
                postponeTravel(userId, travel.zone);
                setTravel(null);
              }}
            >
              Not now
            </button>
          </div>
        </div>
      )}
      <AnimatePresence>
        {toast &&
          (sheet ||
            tab === "insights" ||
            welcome ||
            (tab === "circles" && !(circleView === "detail" && circle))) && (
            <motion.div
              className={"toast" + (sheet ? " over-sheet" : "")}
              role="status"
              // The always-present region below announces it.
              aria-live="off"
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 10, opacity: 0 }}
            >
              <Art id="icoCoin" size={29} />
              <span>{toast}</span>
              <button onClick={() => setToast("")} aria-label="Dismiss">
                <X size={16} />
              </button>
            </motion.div>
          )}
      </AnimatePresence>
      {/* Mounted before any message, so screen readers announce each one. */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {toast}
      </div>
      <AnimatePresence>
        {sheet && sheet !== "location" && (
          <Sheet
            title={
              {
                location: "Prayer times for",
                settings: "Your space",
                create: "Start a circle",
                join: "Join your people",
                invite: "Invite to your circle",
                goal: "A shared intention",
                auth: "Welcome to Saff",
                member: (viewedMember?.name || "Member") + "’s journey",
                circle: circle?.name || "Circle",
                onboarding: "Let’s set up your space",
                delete: "Delete your account",
                notify: "Never miss a prayer",
                character: "Choose your character",
                honesty: "A gentle check",
                confirm: confirming?.title || "Are you sure?",
                qibla: "Qibla direction",
              }[sheet]
            }
            close={() => {
              if (sheet === "onboarding") setSkippedSetup(true);
              if (sheet === "notify") return finishNotify();
              if (sheet === "character") return finishCharacter();
              if (sheet === "confirm")
                return setSheet(confirming?.back ?? null);
              setSheet(null);
            }}
          >
            {sheet === "circle" && circle && (
              <>
                <p className="muted circle-role">
                  {circle.owner === userId ? "Admin" : "Member"} ·{" "}
                  {circle.members.length}{" "}
                  {circle.members.length === 1 ? "member" : "members"}
                </p>
                {circle.code ? (
                  <button
                    className="text-button full"
                    onClick={() => open("invite")}
                  >
                    <Share2 size={16} />
                    Invite to {circle.name}
                  </button>
                ) : (
                  <p className="muted circle-note">
                    Only the admin can invite people to {circle.name}.
                  </p>
                )}
                {circle.owner === userId && (
                  <>
                    <label className="toggle-label">
                      <span>
                        <strong>Members can invite</strong>
                        <small>
                          Let everyone in {circle.name} share the invite link.
                          Turning this off changes the code.
                        </small>
                      </span>
                      <input
                        type="checkbox"
                        checked={invitesSaving ?? !!circle.membersCanInvite}
                        disabled={pending}
                        onChange={(e) => {
                          const allowed = e.target.checked;
                          setInvitesSaving(allowed);
                          run(async () => {
                            try {
                              await app.setMemberInvites(circle.id, allowed);
                            } finally {
                              setInvitesSaving(null);
                            }
                            notify(
                              allowed
                                ? "Members can now invite people."
                                : "Only you can invite now. The invite code has changed.",
                            );
                          });
                        }}
                      />
                    </label>
                    <button
                      className="text-button full"
                      disabled={pending}
                      onClick={() =>
                        confirmFirst({
                          title: "Reset invite code?",
                          text: `Links and codes already shared for ${circle.name} will stop working.`,
                          action: "Reset code",
                          back: "circle",
                          after: "circle",
                          act: async () => {
                            await app.resetInviteCode(circle.id);
                            notify(
                              "New invite code ready. Old links no longer work.",
                            );
                          },
                        })
                      }
                    >
                      <RotateCcw size={16} />
                      Reset invite code
                    </button>
                    <button
                      className="text-button full"
                      onClick={() => open("goal")}
                    >
                      Edit monthly circle goal
                    </button>
                  </>
                )}
                <button
                  className="text-button danger full"
                  disabled={pending}
                  onClick={() =>
                    confirmFirst({
                      title: "Leave " + circle.name + "?",
                      text:
                        circle.owner === userId && circle.members.length > 1
                          ? "You will stop seeing each other’s prayers. The longest-standing member becomes the admin, and you will need a new invite to come back."
                          : "You will stop seeing each other’s prayers, and you will need an invite to come back.",
                      action: "Leave circle",
                      back: "circle",
                      after: null,
                      act: async () => {
                        await app.leaveCircle(circle.id);
                        setCircleView("list");
                        notify("You left the circle.");
                      },
                    })
                  }
                >
                  <LogOut size={16} />
                  Leave {circle.name}
                </button>
              </>
            )}
            {sheet === "qibla" && (
              <QiblaFinder
                latitude={settings.latitude}
                longitude={settings.longitude}
                city={settings.city}
              />
            )}
            {sheet === "confirm" && confirming && (
              <>
                <p className="muted">{confirming.text}</p>
                <button
                  className="primary destructive full"
                  disabled={pending}
                  onClick={() =>
                    run(async () => {
                      await confirming.act();
                      setSheet(confirming.after);
                    })
                  }
                >
                  {confirming.action}
                </button>
                <button
                  autoFocus
                  className="text-button full"
                  disabled={pending}
                  onClick={() => setSheet(confirming.back)}
                >
                  Cancel
                </button>
              </>
            )}
            {sheet === "member" && viewedMember && (
              <>
                <p className="muted">
                  Shared with your circle ·{" "}
                  {viewedMember.records.length.toLocaleString()} prayers
                  recorded
                </p>
                <label>
                  Explore a day
                  <input
                    type="date"
                    max={viewedMember.localDate || today}
                    value={viewedDate}
                    onChange={(e) => setMemberDay(e.target.value)}
                  />
                </label>
                <div className="shared-prayers">
                  {PRAYERS.map((p, i) => (
                    <div key={p}>
                      <Art id={"ico" + NAMES[i]} size={35} />
                      <strong>{NAMES[i]}</strong>
                      <span>
                        {viewedMember.records.some(
                          (r) => r.date === viewedDate && r.prayer === p,
                        )
                          ? "Prayed"
                          : "Not recorded"}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="section-title">
                  <h3>Achievements</h3>
                </div>
                <div className="badges-grid">
                  {badges(
                    viewedMember.records,
                    viewedMember.localDate || today,
                    circles,
                  ).map((b) => (
                    <div
                      key={b.id}
                      className={
                        "badge-card " + (b.have >= b.need ? "earned" : "locked")
                      }
                    >
                      <Medal med={b.med} glyph={b.glyph} size={54} />
                      <strong>{b.name}</strong>
                      <small>
                        {b.have >= b.need ? "Earned" : `${b.have} / ${b.need}`}
                      </small>
                    </div>
                  ))}
                </div>
              </>
            )}
            {sheet === "onboarding" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  run(async () => {
                    if (!draft.gender)
                      throw new UserError("Choose male or female.");
                    await app.saveSettings({ ...draft, onboarded: true });
                    setSheet(null);
                    notify("Assalamu alaikum, " + draft.name.trim() + ".");
                  });
                }}
              >
                <p className="muted">
                  Your circles will see your name and character beside your
                  prayers. Your location only sets your prayer times.
                </p>
                <label>
                  Your name
                  <input
                    autoFocus
                    required
                    maxLength={50}
                    autoComplete="given-name"
                    placeholder="e.g. Amina"
                    value={draft.name}
                    onChange={(e) =>
                      setDraft({ ...draft, name: e.target.value })
                    }
                  />
                </label>
                <div className="section-title">
                  <h3>You are</h3>
                </div>
                <CharacterChoice
                  value={draft.gender}
                  choose={(gender) => setDraft((d) => ({ ...d, gender }))}
                />
                <div className="section-title">
                  <h3>Where do you pray?</h3>
                </div>
                <CityPicker
                  value={draft}
                  pick={(c) => setDraft((d) => ({ ...d, ...placeSettings(c) }))}
                  useGps={() =>
                    locate(
                      (place) =>
                        setDraft((d) => ({ ...d, ...placeSettings(place) })),
                      () =>
                        notify("Location unavailable. Choose a city below."),
                    )
                  }
                />
                <p className="fine-print">
                  {methodLabel(draft.method, true)} method ·{" "}
                  {draft.hanafi ? "Hanafi" : "Standard"} Asr, chosen for your
                  region. You can change them and your reminders later in
                  settings.
                </p>
                <button className="primary full" disabled={pending}>
                  Start my journey <ArrowRight size={17} />
                </button>
              </form>
            )}
            {sheet === "settings" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  run(async () => {
                    await app.saveSettings(draft);
                    setSheet(null);
                    notify("Your preferences are saved.");
                  });
                }}
              >
                <label>
                  Your name
                  <input
                    required
                    maxLength={50}
                    value={draft.name}
                    onChange={(e) =>
                      setDraft({ ...draft, name: e.target.value })
                    }
                  />
                </label>
                <div className="section-title">
                  <h3>You are</h3>
                </div>
                <CharacterChoice
                  value={draft.gender}
                  choose={(gender) => setDraft((d) => ({ ...d, gender }))}
                />
                <div className="section-title">
                  <h3>Where you pray</h3>
                </div>
                <CityPicker
                  value={draft}
                  pick={(c) => setDraft((d) => ({ ...d, ...placeSettings(c) }))}
                  useGps={() =>
                    locate(
                      (place) =>
                        setDraft((d) => ({ ...d, ...placeSettings(place) })),
                      () =>
                        notify("Location unavailable. Choose a city below."),
                    )
                  }
                />
                <label>
                  Calculation method
                  <select
                    value={draft.method}
                    onChange={(e) =>
                      setDraft({ ...draft, method: e.target.value })
                    }
                  >
                    {METHODS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Asr time
                  <select
                    value={draft.hanafi ? "hanafi" : "standard"}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        hanafi: e.target.value === "hanafi",
                      })
                    }
                  >
                    <option value="standard">
                      Standard (Shafiʿi, Maliki, Hanbali)
                    </option>
                    <option value="hanafi">Hanafi (later Asr)</option>
                  </select>
                </label>
                <label>
                  City or location name
                  <input
                    required
                    maxLength={80}
                    value={draft.city}
                    onChange={(e) =>
                      setDraft({ ...draft, city: e.target.value })
                    }
                  />
                </label>
                <div className="form-grid">
                  <label>
                    Latitude
                    <input
                      type="number"
                      step="any"
                      min={-90}
                      max={90}
                      required
                      value={draft.latitude}
                      onChange={(e) =>
                        setDraft({ ...draft, latitude: Number(e.target.value) })
                      }
                    />
                  </label>
                  <label>
                    Longitude
                    <input
                      type="number"
                      step="any"
                      min={-180}
                      max={180}
                      required
                      value={draft.longitude}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          longitude: Number(e.target.value),
                        })
                      }
                    />
                  </label>
                </div>
                <label>
                  Timezone
                  <input
                    required
                    value={draft.timezone}
                    onChange={(e) =>
                      setDraft({ ...draft, timezone: e.target.value })
                    }
                  />
                </label>
                <label className="toggle-label">
                  <span>
                    <strong>Prayer reminders</strong>
                    <small>Turn off to privately pause reminders.</small>
                  </span>
                  <input
                    type="checkbox"
                    checked={draft.reminders}
                    onChange={(e) =>
                      setDraft({ ...draft, reminders: e.target.checked })
                    }
                  />
                </label>
                {draft.reminders && (
                  <>
                    <label>
                      Remind me
                      <select
                        value={draft.offset}
                        onChange={(e) =>
                          setDraft({ ...draft, offset: Number(e.target.value) })
                        }
                      >
                        <option value={0}>At prayer time</option>
                        <option value={5}>5 minutes after</option>
                        <option value={15}>15 minutes after</option>
                        <option value={30}>30 minutes after</option>
                      </select>
                    </label>
                    <div className="reminder-prayers">
                      {PRAYERS.map((p, i) => (
                        <label key={p}>
                          <input
                            type="checkbox"
                            checked={draft.reminderPrayers.includes(p)}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                reminderPrayers: e.target.checked
                                  ? [...draft.reminderPrayers, p]
                                  : draft.reminderPrayers.filter(
                                      (x) => x !== p,
                                    ),
                              })
                            }
                          />
                          {NAMES[i]}
                        </label>
                      ))}
                    </div>
                  </>
                )}
                <label className="toggle-label">
                  <span>
                    <strong>Gentle nudges from circles</strong>
                    <small>At most one per prayer, across your circles.</small>
                  </span>
                  <input
                    type="checkbox"
                    checked={draft.nudges}
                    onChange={(e) =>
                      setDraft({ ...draft, nudges: e.target.checked })
                    }
                  />
                </label>
                {devicePush === "on" ? (
                  <button
                    type="button"
                    className="secondary full"
                    onClick={() =>
                      run(async () => {
                        await disablePush(supabase!);
                        setDevicePush("off");
                        notify("This device will no longer receive reminders.");
                      })
                    }
                  >
                    <BellOff size={16} />
                    Turn off notifications on this device
                  </button>
                ) : devicePush === "install" ? null : devicePush ===
                  "blocked" ? (
                  <p className="fine-print">
                    Notifications are blocked for Saff in this browser. Allow
                    them in your browser’s site settings to get reminders here.
                  </p>
                ) : (
                  <button
                    type="button"
                    className="secondary full"
                    onClick={() =>
                      run(async () => {
                        if (!userId || !supabase)
                          throw new UserError("Please sign in to continue.");
                        await enablePush(supabase);
                        setDevicePush("on");
                        notify("This device is ready for reminders.");
                      })
                    }
                  >
                    <Bell size={16} />
                    Enable notifications on this device
                  </button>
                )}
                {install && (
                  <div className="install-entry">
                    <button
                      type="button"
                      className="secondary full"
                      aria-expanded={
                        install === "ios" ? installHelp : undefined
                      }
                      onClick={() =>
                        install === "ios"
                          ? setInstallHelp((shown) => !shown)
                          : run(async () => {
                              if ((await promptInstall()) === "accepted")
                                notify("Saff is being added to this device.");
                            })
                      }
                    >
                      <SquarePlus size={16} />
                      Install Saff
                    </button>
                    {install === "ios" && installHelp && (
                      <ol className="install-steps">
                        <li>
                          Tap <ShareIcon size={14} aria-hidden="true" /> Share
                          in Safari’s toolbar
                        </li>
                        <li>Choose Add to Home Screen, then Add</li>
                        <li>Open Saff from your Home Screen</li>
                      </ol>
                    )}
                    <p className="fine-print">
                      {devicePush === "install"
                        ? "Reminders on iPhone and iPad work once Saff is on your Home Screen."
                        : "Open Saff like an app, straight from your home screen."}
                    </p>
                  </div>
                )}
                <button className="primary full" disabled={pending}>
                  Save preferences{" "}
                  {pending ? (
                    <LoaderCircle className="spin" size={16} />
                  ) : (
                    <Check size={16} />
                  )}
                </button>
                {userId && (
                  <div className="data-export">
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => downloadData("json")}
                    >
                      <Download size={16} />
                      Download my data
                    </button>
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => downloadData("csv")}
                    >
                      Prayer records as CSV
                    </button>
                  </div>
                )}
                {supabase && (
                  <button
                    type="button"
                    className="text-button danger"
                    onClick={() =>
                      run(async () => {
                        await app.signOut();
                        setSheet(null);
                      })
                    }
                  >
                    <LogOut size={16} />
                    Sign out
                  </button>
                )}
                {supabase && (
                  <button
                    type="button"
                    className="text-button danger"
                    onClick={() => open("delete")}
                  >
                    <Trash2 size={16} />
                    Delete account
                  </button>
                )}
                <p className="fine-print">
                  <a href="/privacy" target="_blank" className="mint-text">
                    Privacy policy
                  </a>
                  {" · "}
                  <a href="/terms" target="_blank" className="mint-text">
                    Terms of service
                  </a>
                  <br />© {new Date().getFullYear()} Aixel Tech
                </p>
              </form>
            )}
            {(sheet === "create" || sheet === "join") && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  run(async () => {
                    if (sheet === "create") {
                      const id = await app.createCircle(formValue.trim());
                      setCircleId(id);
                    } else await app.joinCircle(formValue);
                    setSheet(null);
                    navigate("circles");
                    // A new circle opens straight away so its admin can invite people.
                    if (sheet === "create") setCircleView("detail");
                    notify(
                      sheet === "create"
                        ? "Your circle is ready. Make room for your people."
                        : "Welcome to your circle.",
                    );
                  });
                }}
              >
                <p className="muted">
                  {sheet === "create"
                    ? "A little place to grow together with family or friends."
                    : "Enter the invite code shared by someone in your circle."}
                </p>
                <label>
                  {sheet === "create" ? "Circle name" : "Invite code"}
                  <input
                    autoFocus
                    required
                    minLength={sheet === "create" ? 2 : 6}
                    maxLength={sheet === "create" ? 60 : 12}
                    placeholder={
                      sheet === "create"
                        ? "e.g. The Rahman Family"
                        : "e.g. SAFF26"
                    }
                    value={formValue}
                    onChange={(e) => setFormValue(e.target.value)}
                  />
                </label>
                <div className="privacy-note">
                  <Users size={20} />
                  <p>
                    By {sheet === "create" ? "creating" : "joining"} a circle,
                    your existing prayer history, progress, and achievements
                    become visible to all its members.
                  </p>
                </div>
                <button className="primary full" disabled={pending}>
                  {sheet === "create" ? "Create circle" : "Join circle"}
                  <ArrowRight size={17} />
                </button>
              </form>
            )}
            {sheet === "invite" && (
              <>
                <p className="muted">
                  Invite someone to {circle?.name}. Everyone in the circle can
                  see each other’s prayer progress.
                </p>
                <div className="invite-code">
                  {circle?.code || "Only the circle admin can invite"}
                </div>
                {circle?.code && (
                  <>
                    <p className="invite-link" aria-label="Invite link">
                      {inviteLink}
                    </p>
                    <button
                      className="primary full"
                      onClick={() =>
                        run(async () => {
                          if (await shareInvite()) return;
                          await navigator.clipboard.writeText(inviteLink);
                          notify("Invite link copied. Send it to your people.");
                        })
                      }
                    >
                      <Share2 size={17} />
                      Share invite link
                    </button>
                    <button
                      className="text-button full"
                      onClick={() =>
                        run(async () => {
                          await navigator.clipboard.writeText(circle.code!);
                          notify("Invite code copied.");
                        })
                      }
                    >
                      <Copy size={16} />
                      Copy code only
                    </button>
                  </>
                )}
              </>
            )}
            {sheet === "notify" && (
              <>
                <div className="notify-art">
                  <Art id="icoIsha" size={72} />
                </div>
                <p className="muted">
                  Get a gentle reminder at each prayer time in {settings.city},
                  and let your circle nudge you when a prayer is still open.
                </p>
                {devicePush === "install" ? (
                  <>
                    <p className="notify-install">
                      Add Saff to your Home Screen to get reminders
                    </p>
                    <ul className="notify-points">
                      <li>
                        In Safari, tap the Share button, then Add to Home Screen
                      </li>
                      <li>Open Saff from your Home Screen</li>
                      <li>Turn on notifications when Saff offers them</li>
                    </ul>
                    <button
                      className="primary full"
                      disabled={pending}
                      onClick={finishNotify}
                    >
                      <Check size={17} />
                      Got it
                    </button>
                  </>
                ) : devicePush === "blocked" ? (
                  <>
                    <ul className="notify-points">
                      <li>
                        Notifications are blocked for Saff in this browser
                      </li>
                      <li>
                        Tap the lock or settings icon next to the address, or
                        open this browser’s site settings
                      </li>
                      <li>Allow notifications, then reopen Saff</li>
                    </ul>
                    <button
                      className="primary full"
                      disabled={pending}
                      onClick={finishNotify}
                    >
                      <Check size={17} />
                      Got it
                    </button>
                  </>
                ) : (
                  <>
                    <ul className="notify-points">
                      <li>All five prayers, at their start time</li>
                      <li>At most one nudge per prayer, across your circles</li>
                      <li>Change or turn off anytime in Settings</li>
                    </ul>
                    {notifyError && (
                      <p role="alert" className="notify-error">
                        {notifyError}
                      </p>
                    )}
                    <button
                      className="primary full"
                      disabled={pending}
                      onClick={() => run(turnOnNotifications)}
                    >
                      <Bell size={17} />
                      Turn on notifications
                    </button>
                    <button
                      className="text-button full"
                      disabled={pending}
                      onClick={finishNotify}
                    >
                      Not now
                    </button>
                  </>
                )}
              </>
            )}
            {sheet === "character" && (
              <>
                <p className="muted">
                  Your circle sees your character beside your prayers, in place
                  of your initials.
                </p>
                <CharacterChoice
                  value={settings.gender}
                  disabled={pending}
                  choose={(gender) =>
                    run(async () => {
                      await app.saveSettings({ ...settings, gender });
                      finishCharacter();
                      notify("Your character is saved.");
                    })
                  }
                />
                <button
                  className="text-button full"
                  disabled={pending}
                  onClick={finishCharacter}
                >
                  Not now
                </button>
              </>
            )}
            {sheet === "honesty" && late && (
              <>
                <p className="honesty-day">
                  <Art
                    id={"ico" + NAMES[PRAYERS.indexOf(late.prayer)]}
                    size={22}
                  />
                  {NAMES[PRAYERS.indexOf(late.prayer)]} ·{" "}
                  {late.day === today
                    ? "today"
                    : late.day === shiftDate(today, -1)
                      ? "yesterday"
                      : new Date(late.day + "T12:00:00Z").toLocaleDateString(
                          "en-GB",
                          {
                            weekday: "short",
                            day: "numeric",
                            month: "short",
                            timeZone: "UTC",
                          },
                        )}
                </p>
                <p className="muted">
                  Missing a prayer happens, and making it up is always good.
                  Just be honest with yourself: this record is between you and
                  Allah.
                </p>
                <blockquote className="honesty-reminder">
                  <p>“{HONESTY_REMINDERS[late.reminder].text}”</p>
                  <cite>{HONESTY_REMINDERS[late.reminder].source}</cite>
                </blockquote>
                <p className="honesty-question">
                  Did you pray {NAMES[PRAYERS.indexOf(late.prayer)]}?
                </p>
                <button
                  className="primary full"
                  disabled={pending}
                  onClick={() => {
                    setSheet(null);
                    record(late.prayer, late.day);
                  }}
                >
                  <Check size={17} />
                  Yes, I prayed it
                </button>
                <button
                  className="text-button full"
                  disabled={pending}
                  onClick={() => {
                    setSheet(null);
                    notify(
                      "No worries. Make up " +
                        NAMES[PRAYERS.indexOf(late.prayer)] +
                        " when you can, then mark it here.",
                    );
                  }}
                >
                  Not yet
                </button>
              </>
            )}
            {sheet === "delete" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  run(async () => {
                    await app.deleteAccount();
                    setSheet(null);
                    notify("Your account and prayer history were deleted.");
                  });
                }}
              >
                <p className="muted">
                  This permanently deletes your prayer history, settings and
                  reminders, and removes you from every circle. Circles you own
                  pass to their longest-standing member; circles with no one
                  else in them are deleted. This cannot be undone.
                </p>
                <label>
                  Type DELETE to confirm
                  <input
                    autoFocus
                    required
                    autoComplete="off"
                    autoCapitalize="characters"
                    value={formValue}
                    onChange={(e) => setFormValue(e.target.value)}
                  />
                </label>
                <button
                  className="primary destructive full"
                  disabled={pending || formValue.trim() !== "DELETE"}
                >
                  <Trash2 size={17} />
                  Delete my account
                </button>
              </form>
            )}
            {sheet === "goal" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  run(async () => {
                    await app.setGoal(circle!.id, Number(formValue));
                    setSheet(null);
                    notify("Circle goal updated.");
                  });
                }}
              >
                <p className="muted">
                  Choose the total prayers your circle hopes to record this
                  month.
                </p>
                <label>
                  Monthly prayer goal
                  <input
                    type="number"
                    required
                    min={1}
                    max={100000}
                    placeholder={String(circle?.goal)}
                    value={formValue}
                    onChange={(e) => setFormValue(e.target.value)}
                  />
                </label>
                <button className="primary full" disabled={pending}>
                  Save goal <Check size={17} />
                </button>
              </form>
            )}
            {sheet === "auth" && !codeSent && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  run(async () => {
                    await sendCode();
                    setCodeSent(true);
                    notify("Check your email for your sign-in code.");
                  });
                }}
              >
                <p className="muted">
                  {invited
                    ? "You’ve been invited to a circle. Sign in to join it."
                    : "One account for your prayers, your circles, and wherever life takes you."}
                </p>
                <label>
                  Email address
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                  />
                </label>
                {!supabase && (
                  <p role="alert" className="muted">
                    Sign-in is temporarily unavailable. Please try again later.
                  </p>
                )}
                <button
                  className="primary full"
                  disabled={pending || !supabase}
                >
                  <Mail size={17} />
                  Email me a sign-in code
                </button>
                <p className="fine-print">
                  We’ll email you a short sign-in code. No password to remember.
                  By continuing you agree to our{" "}
                  <a href="/terms" target="_blank" className="mint-text">
                    terms
                  </a>{" "}
                  and{" "}
                  <a href="/privacy" target="_blank" className="mint-text">
                    privacy policy
                  </a>
                  .
                </p>
              </form>
            )}
            {sheet === "auth" && codeSent && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  run(async () => {
                    const { error } = await supabase!.auth.verifyOtp({
                      email,
                      token: code.replace(/\s/g, ""),
                      type: "email",
                    });
                    if (error)
                      throw /expired|invalid/i.test(error.message)
                        ? new UserError(
                            "That code is incorrect or has expired. Check the latest email or send a new code.",
                          )
                        : error;
                  });
                }}
              >
                <p className="muted">
                  Enter the code we sent to <strong>{email}</strong>, or open
                  the link in that email on this device.
                </p>
                <label>
                  Sign-in code
                  <input
                    autoFocus
                    required
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9 ]{6,12}"
                    maxLength={12}
                    placeholder="123456"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                  />
                </label>
                <button className="primary full" disabled={pending}>
                  Sign in <ArrowRight size={17} />
                </button>
                <button
                  type="button"
                  className="text-button full"
                  disabled={pending}
                  onClick={() =>
                    run(async () => {
                      await sendCode();
                      setCode("");
                      notify("A new code is on its way.");
                    })
                  }
                >
                  Send a new code
                </button>
                <button
                  type="button"
                  className="text-button full"
                  onClick={() => {
                    setCodeSent(false);
                    setCode("");
                  }}
                >
                  Use a different email
                </button>
              </form>
            )}
          </Sheet>
        )}
      </AnimatePresence>
    </div>
  );
}
