import type { Metadata } from "next";
import { CONTACT_EMAIL } from "@/lib/site";
export const metadata: Metadata = {
  title: "Delete your account",
  alternates: { canonical: "/delete-account" },
};
// Public page for app-store listings that require a web route to account deletion.
export default function DeleteAccount() {
  return (
    <main className="doc-page">
      <a href="/" className="doc-back">
        ← Back to Saff
      </a>
      <h1>Delete your Saff account</h1>
      <p>You can delete your account and its data yourself at any time:</p>
      <ol>
        <li>
          Open <a href="/">Saff</a> and sign in with your email address.
        </li>
        <li>
          Open Settings. On a phone, tap your city at the top of Today, then the
          gear button. On a computer, click the gear at the top right or your
          name in the sidebar.
        </li>
        <li>Choose Delete account.</li>
        <li>Type DELETE and confirm.</li>
      </ol>
      <h2>What is deleted</h2>
      <p>
        Your profile, email address, name, location settings, prayer records,
        circle memberships, kind words you sent or received, notification
        settings and device registrations are deleted straight away. Circles you
        own pass to their longest-standing member, and circles with no other
        members are deleted. Nudges you sent stay on record without your name.
      </p>
      <p>
        Copies in our database provider’s backups expire on that provider’s
        schedule. Deletion cannot be undone.
      </p>
      <h2>Can’t sign in?</h2>
      <p>
        Email <a href={"mailto:" + CONTACT_EMAIL}>{CONTACT_EMAIL}</a> from the
        address you use with Saff and we will delete the account for you.
      </p>
      <p className="muted">
        See the <a href="/privacy">privacy policy</a> and{" "}
        <a href="/terms">terms of service</a> for details.
      </p>
    </main>
  );
}
