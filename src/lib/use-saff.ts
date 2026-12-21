"use client";
import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "./supabase";
import { detachDevice } from "./push";
import { friendlyError, UserError } from "./errors";
import {
  DEFAULT_SETTINGS,
  Settings,
  RecordItem,
  Circle,
  Prayer,
  dateKey,
} from "./domain";
export function useSaff() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS),
    [records, setRecords] = useState<RecordItem[]>([]),
    [circles, setCircles] = useState<Circle[]>([]),
    [ready, setReady] = useState(false),
    [userId, setUserId] = useState<string | null>(null),
    [error, setError] = useState(""),
    [welcome, setWelcome] = useState(true);
  const identity = useRef<string | null>(null);
  // Loads are numbered so only the newest answer applies. Writes in flight
  // (and the moment each starts or ends, `writeMark`) void any dashboard
  // fetched before them, so an older answer never overwrites a fresh tap.
  const loadSeq = useRef(0),
    writes = useRef(0),
    writeMark = useRef(0);
  const load = useCallback(async (id: string) => {
    if (!supabase)
      throw new UserError(
        "Sign-in is temporarily unavailable. Please try again later.",
      );
    const seq = ++loadSeq.current,
      mark = writeMark.current;
    const { data, error } = await supabase.rpc("get_dashboard");
    if (identity.current !== id) return;
    if (seq !== loadSeq.current) return;
    if (writes.current > 0 || mark !== writeMark.current) return;
    if (error) throw error;
    if (!data?.settings)
      throw new UserError(
        "Your account could not be loaded. Please try again in a moment.",
      );
    setSettings({ ...DEFAULT_SETTINGS, ...data.settings });
    setRecords(data.records || []);
    setCircles(data.circles || []);
    setError("");
    setWelcome(false);
  }, []);
  useEffect(() => {
    let active = true;
    // Retire only the old sample workspace; never import it into real accounts.
    try {
      localStorage.removeItem("saff-v1");
      Object.keys(localStorage)
        .filter((key) => key.startsWith("saff-nudge-"))
        .forEach((key) => localStorage.removeItem(key));
    } catch {
      /* Storage may be disabled; authentication will report its own errors. */
    }
    if (!supabase) {
      setReady(true);
      return;
    }
    const initialize = async (id: string | null) => {
      if (!active) return;
      if (identity.current !== id) {
        setSettings(DEFAULT_SETTINGS);
        setRecords([]);
        setCircles([]);
        setWelcome(true);
      }
      identity.current = id;
      setUserId(id);
      setError("");
      try {
        if (id) await load(id);
      } catch (e) {
        if (active && identity.current === id) setError(friendlyError(e));
      } finally {
        if (active) setReady(true);
      }
    };
    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        // RPCs must run outside the auth callback's lock.
        setTimeout(() => {
          void initialize(session?.user.id ?? null);
        }, 0);
      },
    );
    // Also surface session-storage/network initialization errors.
    supabase.auth
      .getSession()
      .then(({ error }) => {
        if (active && error) {
          setError(friendlyError(error));
          setReady(true);
        }
      })
      .catch((e) => {
        if (active) {
          setError(friendlyError(e));
          setReady(true);
        }
      });
    return () => {
      active = false;
      identity.current = null;
      listener.subscription.unsubscribe();
    };
  }, [load]);
  useEffect(() => {
    if (!supabase || !userId || welcome) return;
    // Background refreshes stay quiet: a failure (offline, say) keeps what is
    // on screen, and the next refresh tries again.
    let last = 0,
      soon: ReturnType<typeof setTimeout> | undefined;
    const visible = () => document.visibilityState === "visible";
    const refresh = () => {
      clearTimeout(soon);
      soon = undefined;
      last = Date.now();
      load(userId).catch((e) => console.warn("Background refresh failed", e));
    };
    // Coming back to the app (focus and visibility often fire together).
    const resume = () => {
      if (visible() && Date.now() - last > 2000) refresh();
    };
    const timer = setInterval(() => {
      if (visible()) refresh();
    }, 60000);
    // A burst of Realtime changes becomes one refresh; hidden tabs catch up on return.
    const changed = () => {
      if (visible() && !soon) soon = setTimeout(refresh, 1000);
    };
    window.addEventListener("focus", resume);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", resume);
    const channel = supabase
      .channel("records")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "prayer_records" },
        changed,
      )
      .subscribe();
    return () => {
      clearInterval(timer);
      clearTimeout(soon);
      window.removeEventListener("focus", resume);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", resume);
      supabase?.removeChannel(channel);
    };
  }, [userId, welcome, load]);
  function account() {
    if (!supabase || !userId)
      throw new UserError("Please sign in to continue.");
    return { client: supabase, id: userId };
  }
  // Runs one write. While any write is in flight, dashboard answers are ignored.
  async function write<T>(fn: () => Promise<T>) {
    writes.current++;
    writeMark.current++;
    try {
      return await fn();
    } finally {
      writes.current--;
      writeMark.current++;
    }
  }
  // After the last write in flight, reload once to match the server. The write
  // itself succeeded, so a failed reload stays quiet; the next refresh retries.
  async function settle(id: string) {
    if (writes.current > 0) return;
    await load(id).catch((e) => console.warn("Refresh after saving failed", e));
  }
  // Applies one change to your records everywhere they appear.
  function changeMine(id: string, change: (rs: RecordItem[]) => RecordItem[]) {
    setRecords(change);
    setCircles((cs) =>
      cs.map((c) => ({
        ...c,
        members: c.members.map((m) =>
          m.id === id ? { ...m, records: change(m.records) } : m,
        ),
      })),
    );
  }
  async function toggle(prayer: Prayer, date: string) {
    const { client, id } = account();
    const exists = records.some((r) => r.prayer === prayer && r.date === date);
    const without = (rs: RecordItem[]) =>
        rs.filter((r) => r.prayer !== prayer || r.date !== date),
      withIt = (rs: RecordItem[]) =>
        rs.some((r) => r.prayer === prayer && r.date === date)
          ? rs
          : [...rs, { prayer, date }];
    // Functional updates, so taps on other prayers in flight are kept.
    changeMine(id, exists ? without : withIt);
    try {
      await write(async () => {
        const { error } = await client.rpc("set_prayer", {
          p_date: date,
          p_prayer: prayer,
          p_done: !exists,
        });
        if (error) throw error;
      });
    } catch (e) {
      if (identity.current === id) {
        changeMine(id, exists ? withIt : without);
        // The answer may be what was lost, so check what the server kept.
        void settle(id);
      }
      throw e;
    }
    await settle(id);
    return !exists;
  }
  async function saveSettings(next: Settings) {
    const { client, id } = account();
    try {
      dateKey(new Date(), next.timezone);
    } catch {
      throw new UserError("Choose a valid timezone, such as Asia/Karachi.");
    }
    if (!next.name.trim()) throw new UserError("Please enter your name.");
    await write(async () => {
      const { error } = await client.rpc("save_settings", {
        p_settings: next,
      });
      if (error) throw error;
    });
    if (identity.current !== id) return;
    setSettings(next);
    setCircles((cs) =>
      cs.map((c) => ({
        ...c,
        members: c.members.map((m) =>
          m.id === userId
            ? {
                ...m,
                name: next.name,
                nudges: next.nudges,
                gender: next.gender,
              }
            : m,
        ),
      })),
    );
  }
  async function createCircle(name: string) {
    const { client, id } = account();
    const data = await write(async () => {
      const { data, error } = await client.rpc("create_circle", {
        p_name: name,
      });
      if (error) throw error;
      return data;
    });
    await settle(id);
    return data;
  }
  async function joinCircle(code: string) {
    const { client, id } = account();
    await write(async () => {
      const { data, error } = await client.rpc("join_circle", {
        p_code: code.trim().toUpperCase(),
      });
      if (error) throw error;
      // A wrong code comes back as { error } (not raised) so the server can count failed attempts.
      if (data && typeof data === "object" && "error" in data)
        throw new UserError(String(data.error));
    });
    await settle(id);
  }
  // A write followed by a reload, for circle changes.
  async function update(rpc: string, args: Record<string, unknown>) {
    const { client, id } = account();
    await write(async () => {
      const { error } = await client.rpc(rpc, args);
      if (error) throw error;
    });
    await settle(id);
  }
  async function leaveCircle(circle: string) {
    await update("leave_circle", { p_circle: circle });
  }
  async function nudge(member: string, prayer: Prayer) {
    const { client } = account();
    const { error } = await client.rpc("send_nudge", {
      p_recipient: member,
      p_prayer: prayer,
    });
    if (error) throw error;
  }
  async function signOut() {
    if (!supabase) return;
    // Stop this device receiving the departing account's reminders.
    await detachDevice(supabase);
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  }
  async function deleteAccount() {
    const { client } = account();
    await detachDevice(client);
    const { error } = await client.rpc("delete_account");
    if (error) throw error;
    // The account no longer exists, so only this browser's session is cleared.
    await client.auth.signOut({ scope: "local" });
  }
  async function setGoal(circle: string, goal: number) {
    await update("set_circle_goal", { p_circle: circle, p_goal: goal });
  }
  async function setMemberInvites(circle: string, allowed: boolean) {
    await update("set_circle_invites", {
      p_circle: circle,
      p_allowed: allowed,
    });
  }
  async function resetInviteCode(circle: string) {
    await update("reset_circle_code", { p_circle: circle });
  }
  return {
    settings,
    records,
    circles,
    ready,
    userId,
    error,
    setError,
    welcome,
    retry: async () => {
      const { id } = account();
      await load(id);
    },
    toggle,
    saveSettings,
    createCircle,
    joinCircle,
    leaveCircle,
    nudge,
    setGoal,
    setMemberInvites,
    resetInviteCode,
    signOut,
    deleteAccount,
  };
}
