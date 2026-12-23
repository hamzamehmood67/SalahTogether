import type { Metadata } from "next";
import { COMPANY, CONTACT_EMAIL } from "@/lib/site";
export const metadata: Metadata = {
  title: "Privacy policy",
  description:
    "What Saff stores, who can see it, and how to remove it. Saff is operated by Aixel Tech.",
  alternates: { canonical: "/privacy" },
};
// Keep this page in step with what the schema and reminder worker actually store and share.
export default function Privacy() {
  return (
    <main className="doc-page">
      <a href="/" className="doc-back">
        ← Back to Saff
      </a>
      <h1>Privacy policy</h1>
      <p className="muted">Last updated 23 December 2026</p>
      <p>
        Saff is a prayer tracker you can share with family and friends. This
        page explains what Saff stores, who can see it, and how to remove it.
      </p>
      <p>
        Saff is operated by {COMPANY} (“we”, “us”). {COMPANY} is the controller
        of your personal data and decides how it is used. You can reach us at{" "}
        <a href={"mailto:" + CONTACT_EMAIL}>{CONTACT_EMAIL}</a>.
      </p>
      <h2>What we store</h2>
      <ul>
        <li>
          <strong>Your email address</strong>, to send you sign-in codes and
          links.
        </li>
        <li>
          <strong>The name you choose</strong>, shown to people in your circles.
        </li>
        <li>
          <strong>Whether you are male or female</strong>, if you tell us, to
          show your character (a boy in a cap or a girl in a hijab) in place of
          your initials.
        </li>
        <li>
          <strong>Your prayer location settings</strong>: a city label, latitude
          and longitude (precise if you choose “Use my current location”), time
          zone, calculation method and Asr preference. These are used only to
          calculate prayer times and send reminders.
        </li>
        <li>
          <strong>Your prayer records</strong>: which of the five daily prayers
          you marked, on which date, and the time zone you were in.
        </li>
        <li>
          <strong>Circles</strong> you create or join, their names, members,
          monthly goals and invite codes.
        </li>
        <li>
          <strong>Kind words</strong> you send to people in your circles: which
          of the three you chose, who it is for and the day. Only you and that
          person can see it, for seven days and while you still share a circle,
          and we delete it after 30 days.
        </li>
        <li>
          <strong>Notification settings</strong>, and for each device where you
          turn notifications on, the push address your browser provides. We also
          keep your upcoming prayer times and a record of reminders and gentle
          nudges so each is sent once.
        </li>
      </ul>
      <p>
        Your browser keeps your sign-in session, any invite you opened before
        signing in, whether we have already offered you notifications or asked
        you to choose a character, which kind words you have seen, and which
        milestones it has shown you or you chose to work towards, in local
        storage. Saff has no advertising or tracking cookies, and we do not sell
        your data. Our hosting and database providers may keep standard
        technical logs, such as IP addresses, for security and operations.
      </p>
      <p>
        To count visits and see which pages are used, Saff uses Vercel Web
        Analytics, which sets no cookies. For each page view it records the
        time, the page’s path, the site that sent you there, your approximate
        location (country, region and city), and your browser, operating system
        and type of device. Anything after the path is removed before it is
        sent, so invite codes and sign-in links are never recorded; an invite
        link counts as /join/[code]. To count visitors, Vercel turns the request
        into an anonymous code that it discards after 24 hours. These records
        are not tied to you or your IP address, and never include your prayer
        records or anything else in your account.
      </p>
      <p>
        Your prayer records show that you practise Islam, which data protection
        law treats as sensitive information about religious belief. We store
        them only to provide Saff to you and the circles you choose, and never
        use them for anything else.
      </p>
      <h2>Why we use it</h2>
      <ul>
        <li>
          <strong>To provide Saff</strong>: your email, name, settings, prayer
          records and circles are needed to run the service you signed up for.
        </li>
        <li>
          <strong>Your consent</strong>: you choose to record your prayers,
          share your precise location, tell us your character, and turn on
          notifications. You can undo any of these in Settings, or delete your
          account, at any time.
        </li>
        <li>
          <strong>Improving Saff</strong>: anonymous visit counts show us which
          pages people use, without identifying anyone.
        </li>
        <li>
          <strong>Keeping Saff safe</strong>: our providers’ technical logs are
          used to protect the service and fix problems.
        </li>
      </ul>
      <h2>Who can see it</h2>
      <p>
        Your data is private unless you share a circle with someone. When you
        create or join a circle, its members can see your name and character,
        your whole prayer history (including days before you joined), the
        streaks and milestones calculated from it, whether you accept gentle
        nudges, and your current date, which can hint at your time zone. They
        cannot see your email address, location, coordinates or notification
        settings.
      </p>
      <p>
        Anyone with a circle’s invite code or link can join it, so share it only
        with people you trust. When you leave a circle, its members lose access
        to your records unless you still share another circle with them.
      </p>
      <h2>Services we use</h2>
      <p>
        These providers process data for us only to run Saff. Their servers may
        be in a different country from yours.
      </p>
      <ul>
        <li>
          <strong>Supabase</strong> hosts the database and handles sign-in.
        </li>
        <li>
          <strong>Vercel</strong> hosts the app, runs the reminder service, and
          provides the cookieless visit counts described above.
        </li>
        <li>
          <strong>Our email delivery provider</strong> sends sign-in emails on
          our behalf. It receives your email address and the sign-in code.
        </li>
        <li>
          <strong>Your browser’s push service</strong> (for example Google,
          Mozilla or Apple) delivers notifications. A notification contains a
          prayer name and, for a nudge, the sender’s name in Saff.
        </li>
      </ul>
      <h2>Your choices</h2>
      <ul>
        <li>
          Change your name, character and location in Settings at any time.
        </li>
        <li>
          Turn reminders, nudges, or notifications on a particular device on or
          off in Settings.
        </li>
        <li>Leave any circle from its settings (the ⋯ on Circles).</li>
        <li>
          Download a copy of your settings, prayer records and circles from
          Settings → Download my data.
        </li>
        <li>
          Delete your account from Settings → Delete account. See{" "}
          <a href="/delete-account">how account deletion works</a>.
        </li>
      </ul>
      <h2>Your rights</h2>
      <p>
        You can download your own data at any time from Settings → Download my
        data. You can also ask us for a copy of your data, to correct it, or to
        delete it. Email <a href={"mailto:" + CONTACT_EMAIL}>{CONTACT_EMAIL}</a>{" "}
        from the address you use with Saff and we will reply within 30 days.
        Depending on where you live, you may also object to or limit how we use
        your data, and you can complain to your local data protection authority.
      </p>
      <h2>Children</h2>
      <p>
        Saff is for people aged 13 and over, or older where local law sets a
        higher age of digital consent. We do not knowingly keep data about
        younger children. If you think a child has an account, email us and we
        will delete it.
      </p>
      <h2>How long we keep it</h2>
      <p>
        We keep your data while your account exists. Deleting your account
        removes your profile, email address, prayer records, circle memberships,
        kind words you sent or received, notification settings and device
        registrations. Circles you own pass to their longest-standing member,
        and circles with no other members are deleted. Copies in our database
        provider’s backups expire on that provider’s schedule.
      </p>
      <h2>Changes</h2>
      <p>
        If this policy changes, we will update this page and the date at the
        top.
      </p>
      <h2>Contact</h2>
      <p>
        Questions or requests:{" "}
        <a href={"mailto:" + CONTACT_EMAIL}>{CONTACT_EMAIL}</a>
      </p>
      <p className="muted">
        Saff is a product of {COMPANY}. See also the{" "}
        <a href="/terms">terms of service</a>.
      </p>
    </main>
  );
}
