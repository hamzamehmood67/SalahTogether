import type { Metadata } from "next";
import { COMPANY, CONTACT_EMAIL, SITE_URL } from "@/lib/site";
export const metadata: Metadata = {
  title: "Terms of service",
  description: "The terms for using Saff, the prayer tracker by Aixel Tech.",
  alternates: { canonical: "/terms" },
};
export default function Terms() {
  return (
    <main className="doc-page">
      <a href="/" className="doc-back">
        ← Back to Saff
      </a>
      <h1>Terms of service</h1>
      <p className="muted">Last updated 21 December 2026</p>
      <p>
        These terms apply when you use Saff at{" "}
        <a href={SITE_URL}>{SITE_URL.replace(/^https?:\/\//, "")}</a>. Saff is
        provided by {COMPANY} (“we”, “us”). By creating an account or using
        Saff, you agree to these terms and to our{" "}
        <a href="/privacy">privacy policy</a>. If you do not agree, please do
        not use Saff.
      </p>
      <h2>The service</h2>
      <p>
        Saff helps you keep track of the five daily prayers, see prayer times
        for your location, receive reminders, and share your progress in circles
        with family and friends. Saff is free to use. We may add, change or
        remove features over time.
      </p>
      <h2>Who can use Saff</h2>
      <p>
        You must be at least 13 years old, or older if the law where you live
        sets a higher age for using online services without a parent’s consent.
        If you are under 18, please use Saff with the knowledge of a parent or
        guardian. You are responsible for keeping access to your email address
        secure, because that is how you sign in.
      </p>
      <h2>Using Saff respectfully</h2>
      <p>When you use Saff, you agree not to:</p>
      <ul>
        <li>
          use nudges, circle names or your display name to harass, pressure,
          shame or upset other people;
        </li>
        <li>
          post a circle’s invite code or link publicly, or join circles you were
          not invited to;
        </li>
        <li>
          impersonate someone else, or use a name that is offensive or
          misleading;
        </li>
        <li>
          try to access other people’s data, interfere with the service, probe
          it for weaknesses, or use automated tools to overload it;
        </li>
        <li>use Saff for anything unlawful.</li>
      </ul>
      <h2>Your information and your circles</h2>
      <p>
        Your prayer records, name and settings stay yours. You give us
        permission to store and process them only to run Saff for you, as the{" "}
        <a href="/privacy">privacy policy</a> describes. When you join a circle,
        its members can see your name, character and prayer history, including
        days before you joined. Only join circles with people you trust, and
        leave any circle whenever you want.
      </p>
      <p>
        A circle’s admin (the person who created it, or the longest-standing
        member after they leave) sets its monthly goal, decides whether members
        may invite others, and can reset its invite code. No one in a circle can
        change your records or see your email address.
      </p>
      <h2>Prayer times and religious guidance</h2>
      <p>
        Prayer times in Saff are calculated from your location and the
        calculation method and Asr setting you choose. They are estimates and
        may differ from the times announced by your local mosque or scholars.
        Please follow your local mosque or a trusted scholar when it matters.
        Saff is a personal tracking tool. It does not give religious rulings,
        and streaks, milestones and goals are encouragement only.
      </p>
      <h2>Availability</h2>
      <p>
        We work to keep Saff running and your data safe, but Saff is provided
        “as is” and “as available”. We do not promise that it will always be
        available, error-free, or that every reminder will arrive on time.
        Reminders depend on your device, browser and its push service, and may
        be delayed or missed.
      </p>
      <h2>Limitation of liability</h2>
      <p>
        To the extent the law allows, {COMPANY} is not liable for indirect or
        consequential losses, for missed or late reminders, or for lost data,
        arising from your use of Saff. Because Saff is free, our total liability
        to you for any claim about the service is limited to the amount you paid
        us to use it, which is nothing. Nothing in these terms limits rights you
        have under consumer law that cannot be limited.
      </p>
      <h2>Ending your use</h2>
      <p>
        You can stop using Saff at any time and{" "}
        <a href="/delete-account">delete your account</a> from Settings. We may
        suspend or close an account that breaks these terms, puts other people
        at risk, or harms the service. Where it is reasonable, we will tell you
        first by email. We may also stop offering Saff, in which case we will
        give notice in the app or by email beforehand where we can.
      </p>
      <h2>Changes to these terms</h2>
      <p>
        If we change these terms, we will update this page and the date at the
        top. For important changes, we will also let you know in the app or by
        email. If you keep using Saff after a change takes effect, the new terms
        apply.
      </p>
      <h2>Contact</h2>
      <p>
        Questions about these terms:{" "}
        <a href={"mailto:" + CONTACT_EMAIL}>{CONTACT_EMAIL}</a>
      </p>
      <p className="muted">
        Saff is a product of {COMPANY}. See also the{" "}
        <a href="/privacy">privacy policy</a>.
      </p>
    </main>
  );
}
