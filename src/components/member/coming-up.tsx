import type { Person } from "@/lib/journey";
import { SaffMark } from "../history/saff-mark";
import { Art, Medal } from "../ui";

// In place of a history, for someone who has recorded nothing: what will fill
// the page, and how to help them start.
export function ComingUp({ who }: { who: Person }) {
  return (
    <section className="mem-coming">
      <h2>What will show here</h2>
      <ul>
        <li>
          <SaffMark states={["on", "on", "on", "on", "on"]} size={40} />
          <p>
            <strong>Every day, as five pillars.</strong> Each pillar is one
            prayer, Fajr to Isha. It turns gold when{" "}
            {who.you ? "you record" : who.name + " records"} it.
          </p>
        </li>
        <li>
          <Art id="icoFlame" size={40} />
          <p>
            <strong>The story in words.</strong> The first day, full days in a
            row, and the steadiest prayer.
          </p>
        </li>
        <li>
          <Medal med="medGold" glyph="icoCoin" size={40} />
          <p>
            <strong>Milestones.</strong> The very first prayer already brings
            one.
          </p>
        </li>
      </ul>
      {!who.you && (
        <p className="mem-note">
          If {who.name} is new to Saff, you could show how it works: open Today,
          then tap a prayer after praying it.
        </p>
      )}
    </section>
  );
}
