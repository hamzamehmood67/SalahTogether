// Vercel Web Analytics sees only the page path. Invite codes (`?join=CODE`,
// `/join/CODE`) and sign-in tokens (in the query or the hash) never leave the
// device. /privacy describes this; keep both in step.
export function scrubUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  url.search = "";
  url.hash = "";
  url.pathname = url.pathname.replace(/^\/join\/[^/]+/, "/join/[code]");
  return url.toString();
}

// The `beforeSend` hook: an event whose URL cannot be read is dropped.
export function scrubEvent<T extends { url: string }>(event: T): T | null {
  const url = scrubUrl(event.url);
  return url === null ? null : { ...event, url };
}
