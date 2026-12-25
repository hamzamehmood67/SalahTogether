# Zikr & Duas (adhkar) — design

Short design. Approved by the owner on 2026-12-24.

## Intent

A section for remembrance: zikr to repeat (with a tap counter) and duas to read,
grouped by occasion (morning, evening, after salah, before sleep, anytime). The
owner supplies all of the text; this first change builds the base the content
drops into.

## Goals

- One data file holds every entry; adding content touches nothing else.
- A page with Zikr / Duas tabs and occasion filters. Arabic large and
  right-to-left, then transliteration, translation and source.
- Entries with a repeat count work as a tap counter that resets each day and is
  kept on this device only.
- Reachable from Today on phones (a button in the location row, next to Qibla)
  and from the desktop sidebar. The device's back button returns to Today.

## Non-goals

- Saving counts to the account, sharing with circles, streaks or milestones for
  zikr, audio, notifications.

## Anti-goals

- Text the owner did not supply. Claude writes no Qur'an, hadith, dua,
  transliteration or translation; the data file ships empty.
- A fifth tab in the phone tab bar: Today's tab bar is generated from the
  reference design, and changing it means changing `scripts/port-reference.py`.

## Rule exception

The app-owned pages' rule "add no new Qur'an or hadith text" does not apply to
this section, at the owner's request. The text should be reviewed by someone
knowledgeable before release, like the honesty check's.

## Approaches

1. **App-owned page, static data, device-only counts (picked).** Follows the
   pattern of the other app-owned pages; no migration, no RPC; works for
   signed-in people with no extra load on `get_dashboard`.
2. Counts stored in Supabase. Rejected for now: a migration, RPCs, fixture
   changes and privacy-page changes before anyone knows what is worth keeping.
3. A fifth phone tab. Rejected: needs a change to the generated Today screen.

## Shape

- `src/lib/adhkar.ts`: `Dhikr` (id, kind `zikr | dua`, occasions, title,
  arabic, optional transliteration, translation, source, repeat, note),
  `OCCASIONS`, `ADHKAR` (empty), and pure helpers: `entriesFor`,
  `occasionsWith`, `checkAdhkar` (catches mistakes in the data), and the daily
  counter (`readCounts`, `countUp`).
- `src/components/adhkar/adhkar-page.tsx` + `adhkar.css`, class prefix `adh-`.
- `Tab` gains `"adhkar"`. The phone tab bar does not list it; the desktop
  sidebar does.
- Counts: localStorage `saff-adhkar:<user>` = `{ date, counts }`; a new local
  date starts from zero.
- Tests: `tests/adhkar.test.ts` (helpers, and `checkAdhkar` over `ADHKAR`),
  `tests/e2e/adhkar.spec.ts` (open from Today on a phone, from the sidebar on
  desktop, back returns to Today).
