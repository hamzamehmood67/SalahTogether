"use client";
// Cheers: a kind word from one circle member to another. The only place that
// calls get_cheers and send_cheer; the wording and the reading are in cheers.ts.
import { useCallback, useEffect, useRef, useState } from "react";
import { readCheers, type Cheer, type CheerKind } from "./cheers";
import { UserError } from "./errors";
import { supabase } from "./supabase";

export type { Cheer, CheerKind };
export interface Cheers {
  // False until the database has the cheers functions.
  available: boolean;
  // The signed-in account: nobody cheers themselves.
  me: string | null;
  // Your local date by the server's clock, which also dates each cheer.
  today: string;
  // The last seven days, newest first, from people you still share a circle with.
  received: Cheer[];
  // What you already sent this member today, if anything.
  sentToday: (memberId: string) => CheerKind | null;
  // Shows at once, and undoes itself and rejects if it fails.
  send: (memberId: string, kind: CheerKind) => Promise<void>;
}
interface Snapshot {
  user: string;
  today: string;
  received: Cheer[];
  sent: Record<string, CheerKind | null>;
}
export function useCheers(userId: string | null): Cheers {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const identity = useRef<string | null>(null);
  // The app deploys before the SQL is run. Once the database says the functions
  // do not exist, this visit stops asking; the next visit asks again.
  const missing = useRef(false);
  // As in use-saff.ts: only the newest answer applies, and none that was
  // fetched before or during a send.
  const loadSeq = useRef(0),
    writes = useRef(0),
    writeMark = useRef(0);
  // The latest send to each member, so an older one that fails undoes nothing.
  const turns = useRef<Record<string, number>>({});
  const load = useCallback(async (user: string) => {
    if (!supabase || missing.current) return;
    const seq = ++loadSeq.current,
      mark = writeMark.current;
    try {
      const { data, error } = await supabase.rpc("get_cheers");
      if (error?.code === "PGRST202") {
        missing.current = true;
        setSnapshot(null);
      }
      if (error || identity.current !== user || seq !== loadSeq.current) return;
      if (writes.current > 0 || mark !== writeMark.current) return;
      const answer = readCheers(data);
      if (answer) setSnapshot({ user, ...answer });
    } catch {
      // Stays quiet: what is on screen stays, and the next refresh tries again.
    }
  }, []);
  useEffect(() => {
    identity.current = userId;
    if (!supabase || !userId) return;
    let last = 0;
    const visible = () => document.visibilityState === "visible";
    const refresh = () => {
      last = Date.now();
      void load(userId);
    };
    // Focus and visibility often fire together.
    const resume = () => {
      if (visible() && Date.now() - last > 2000) refresh();
    };
    refresh();
    const timer = setInterval(() => {
      if (visible()) refresh();
    }, 60000);
    window.addEventListener("focus", resume);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", resume);
    return () => {
      identity.current = null;
      clearInterval(timer);
      window.removeEventListener("focus", resume);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [userId, load]);

  const mine = userId && snapshot?.user === userId ? snapshot : null;
  function show(user: string, memberId: string, kind: CheerKind | null) {
    setSnapshot((s) =>
      s?.user === user ? { ...s, sent: { ...s.sent, [memberId]: kind } } : s,
    );
  }
  async function send(memberId: string, kind: CheerKind) {
    if (!supabase || !userId || !mine)
      throw new UserError("Please sign in to continue.");
    const before = mine.sent[memberId] ?? null,
      turn = (turns.current[memberId] ?? 0) + 1;
    turns.current[memberId] = turn;
    show(userId, memberId, kind);
    writes.current++;
    writeMark.current++;
    let problem: unknown = null;
    try {
      const { error } = await supabase.rpc("send_cheer", {
        p_recipient: memberId,
        p_kind: kind,
      });
      problem = error;
    } catch (e) {
      problem = e;
    }
    writes.current--;
    writeMark.current++;
    // The account changed meanwhile, so nobody is left to tell.
    if (identity.current !== userId) return new Promise<void>(() => {});
    if (!problem) return;
    if (turns.current[memberId] === turn) show(userId, memberId, before);
    // The answer may be what was lost, so check what the server kept.
    if (!writes.current) void load(userId);
    throw problem;
  }
  return {
    available: !!mine,
    me: userId,
    today: mine?.today ?? "",
    received: mine?.received ?? [],
    sentToday: (memberId) => mine?.sent[memberId] ?? null,
    send,
  };
}
