import { describe, it, expect, vi, afterEach } from "vitest";
import {
  friendlyError,
  isNetworkError,
  UserError,
  OFFLINE_MESSAGE,
  GENERIC_MESSAGE,
} from "../src/lib/errors";

afterEach(() => vi.restoreAllMocks());
const quiet = () => vi.spyOn(console, "error").mockImplementation(() => {});

describe("friendly errors", () => {
  it("explains network failures from every browser as being offline", () => {
    for (const message of [
      "Failed to fetch",
      "TypeError: Failed to fetch",
      "NetworkError when attempting to fetch resource.",
      "TypeError: Load failed",
      "fetch failed",
    ]) {
      expect(isNetworkError({ message })).toBe(true);
      expect(friendlyError(new TypeError(message))).toBe(OFFLINE_MESSAGE);
      // supabase-js returns a fetch failure as a plain object with an empty code.
      expect(friendlyError({ message, code: "", details: "" })).toBe(
        OFFLINE_MESSAGE,
      );
    }
    expect(
      friendlyError({ name: "AuthRetryableFetchError", message: "{}" }),
    ).toBe(OFFLINE_MESSAGE);
  });

  it("says offline whenever the browser knows it is", () => {
    expect(
      friendlyError(new UserError("Choose a day"), { online: false }),
    ).toBe(OFFLINE_MESSAGE);
  });

  it("passes the server's own messages through", () => {
    for (const message of [
      "That invite code was not found",
      "Too many attempts. Please wait a few minutes and try again.",
      "You can be the admin of up to 10 circles. Leave one before creating another.",
      "This circle is full. A circle can have up to 50 members.",
      "You have sent 30 gentle nudges today. You can send more tomorrow.",
      "Prayers older than 400 days cannot be recorded",
      "Prayer times are being prepared. Please try again shortly",
      "This member has paused gentle nudges",
    ])
      expect(
        friendlyError({ message, code: "P0001", details: null, hint: null }),
      ).toBe(message);
  });

  it("passes the app's own checks through", () => {
    expect(friendlyError(new UserError("Please enter your name."))).toBe(
      "Please enter your name.",
    );
  });

  it("hides technical failures and logs them", () => {
    const log = quiet();
    for (const e of [
      { message: "permission denied for table profiles", code: "42501" },
      { message: "JWT expired", code: "PGRST301" },
      { message: "Could not find the function", code: "PGRST202" },
      { message: "<html>502 Bad Gateway</html>", code: "" },
      new Error("Cannot read properties of undefined (reading 'map')"),
      { name: "AuthApiError", message: "Invalid Refresh Token", status: 400 },
      "a thrown string",
      null,
      { message: "", code: "P0001" },
    ])
      expect(friendlyError(e)).toBe(GENERIC_MESSAGE);
    expect(log).toHaveBeenCalledTimes(9);
  });
});
