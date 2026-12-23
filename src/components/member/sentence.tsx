import type { Line } from "@/lib/journey";

// Keeps a number on one line with its words: "8 full days", "21 September".
const bind = (text = "") =>
  text.replace(/\d (full )?(?=[A-Za-z])/g, (s) => s.replaceAll(" ", "\u00a0"));
// A sentence with its one important fact picked out.
export function Sentence({ line }: { line: Line }) {
  return (
    <span>
      {bind(line.before)}
      {line.key && <strong>{bind(line.key)}</strong>}
      {bind(line.after)}
    </span>
  );
}
