import { describe, expect, it } from "vitest";
import { scrubEvent, scrubUrl } from "../src/lib/analytics";

const site = "https://saff.aixeltech.com";

describe("scrubUrl", () => {
  it("keeps a plain page path", () => {
    expect(scrubUrl(site + "/")).toBe(site + "/");
    expect(scrubUrl(site + "/privacy")).toBe(site + "/privacy");
  });

  it("drops the invite code in the query", () => {
    expect(scrubUrl(site + "/?join=FRIENDS123")).toBe(site + "/");
  });

  it("drops sign-in tokens in the query and the hash", () => {
    expect(scrubUrl(site + "/?code=abc-123&type=magiclink")).toBe(site + "/");
    expect(
      scrubUrl(site + "/#access_token=eyJ.x.y&refresh_token=r&type=magiclink"),
    ).toBe(site + "/");
    expect(
      scrubUrl(site + "/?error=access_denied#error_code=otp_expired"),
    ).toBe(site + "/");
  });

  it("collapses invite paths to the route", () => {
    expect(scrubUrl(site + "/join/FRIENDS123")).toBe(site + "/join/[code]");
    expect(scrubUrl(site + "/join/abc%20def?x=1#y")).toBe(
      site + "/join/[code]",
    );
    expect(scrubUrl(site + "/join/CODE/more")).toBe(site + "/join/[code]/more");
    expect(scrubUrl(site + "/join")).toBe(site + "/join");
    expect(scrubUrl(site + "/joined/CODE")).toBe(site + "/joined/CODE");
  });

  it("returns null for a value that is not a URL", () => {
    expect(scrubUrl("not a url")).toBeNull();
    expect(scrubUrl("")).toBeNull();
  });
});

describe("scrubEvent", () => {
  it("rewrites the url and keeps the rest of the event", () => {
    expect(
      scrubEvent({ type: "pageview", url: site + "/join/ABC?join=ABC" }),
    ).toEqual({ type: "pageview", url: site + "/join/[code]" });
  });

  it("drops an event whose url cannot be read", () => {
    expect(scrubEvent({ type: "pageview", url: "::" })).toBeNull();
  });
});
