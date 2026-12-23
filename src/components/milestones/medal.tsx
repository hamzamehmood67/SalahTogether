import { numberOf, type Milestone } from "@/lib/milestones";

// The medal of a milestone, with its number on a plate across the ribbon so a
// week and a month never look alike. Decorative: its name is always beside it.
export function MilestoneMedal({
  m,
  size,
  className = "",
}: {
  m: Milestone;
  size: number;
  className?: string;
}) {
  const number = numberOf(m);
  const width = number ? 10 + number.length * 7.4 : 0;
  return (
    <svg
      className={"mil-medal " + className}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
    >
      <use href={"/saff-symbols.svg#" + m.med} />
      <use
        href={"/saff-symbols.svg#" + m.glyph}
        x={number ? 20 : 19}
        y={number ? 12 : 14}
        width={number ? 24 : 26}
        height={number ? 24 : 26}
      />
      {number && (
        <g>
          <rect
            x={32 - width / 2}
            y="42"
            width={width}
            height="16"
            rx="8"
            fill="#fff6dc"
            stroke="#c4841a"
            strokeWidth="1"
          />
          <text
            x="32"
            y="54.2"
            textAnchor="middle"
            fontFamily="Bricolage, Manrope, sans-serif"
            fontSize="12"
            fontWeight="800"
            fill="#3a2a0a"
          >
            {number}
          </text>
        </g>
      )}
    </svg>
  );
}
