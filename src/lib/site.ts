// Public facts about the deployed service, shared by metadata, legal pages and the UI.
// NEXT_PUBLIC_* values are inlined at build time, so rebuild after changing them.
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://saff.aixeltech.com"
).replace(/\/+$/, "");
export const COMPANY = "Aixel Tech";
export const CONTACT_EMAIL =
  process.env.NEXT_PUBLIC_CONTACT_EMAIL || "support@aixeltech.com";
