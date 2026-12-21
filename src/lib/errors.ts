// What people see when something fails. Messages written for them pass through;
// network and technical failures become plain, calm copy.
export const OFFLINE_MESSAGE =
  "You're offline. Check your connection and try again.";
export const GENERIC_MESSAGE = "Something went wrong. Please try again.";

// A message meant for the person using Saff, safe to show as it is.
export class UserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserError";
  }
}

const NETWORK =
  /failed to fetch|networkerror|network ?error|load failed|network request failed|fetch failed|internet connection appears to be offline|err_internet_disconnected/i;

function field(e: unknown, key: string) {
  return e && typeof e === "object" && key in e
    ? (e as Record<string, unknown>)[key]
    : undefined;
}

export function isNetworkError(e: unknown) {
  const name = field(e, "name"),
    message = field(e, "message");
  if (name === "AuthRetryableFetchError") return true;
  return typeof message === "string" && NETWORK.test(message);
}

export function friendlyError(e: unknown, options: { online?: boolean } = {}) {
  if (options.online === false || isNetworkError(e)) return OFFLINE_MESSAGE;
  const message = field(e, "message");
  const text = typeof message === "string" ? message.trim() : "";
  // Our own client checks, and RPC `raise exception` texts (Postgres P0001),
  // are written for people.
  if (text && (e instanceof UserError || field(e, "code") === "P0001"))
    return text;
  console.error(e);
  return GENERIC_MESSAGE;
}
