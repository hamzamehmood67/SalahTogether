"use client";
// Cheers: a kind word from one circle member to another. Not built yet; the
// pages already place the controls, which stay hidden while `available` is false.
export type CheerKind = "mashallah" | "barakallah" | "dua";
export interface Cheer {
  id: string;
  from: string;
  to: string;
  // The receiver's local date the cheer was sent for.
  day: string;
  kind: CheerKind;
  at: string;
}
export interface Cheers {
  // False until the database has the cheers functions.
  available: boolean;
  received: Cheer[];
  // What you already sent this member today, if anything.
  sentToday: (memberId: string) => CheerKind | null;
  send: (memberId: string, kind: CheerKind) => Promise<void>;
}
const NONE: Cheers = {
  available: false,
  received: [],
  sentToday: () => null,
  send: async () => {},
};
export function useCheers(_userId: string | null): Cheers {
  return NONE;
}
