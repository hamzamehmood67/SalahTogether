// The picture of one milestone, drawn on this device. It carries the medal,
// its name and Saff's mark: nothing about what was not done, and nobody's name.
import { numberOf, type Milestone } from "@/lib/milestones";
import { SITE_URL } from "@/lib/site";

const WIDTH = 1080,
  HEIGHT = 1350;
const HOST = new URL(SITE_URL).host;
// The mark's five pillars, as shares of its height.
const TOPS = [0.4, 0.24, 0.05, 0.24, 0.4];

// Coming back after a pause is between the person and their own page.
export const canShare = (m: Milestone) => m.earned && m.path !== "return";
// One line under the name, true whoever reads it.
export function shareLine(m: Milestone) {
  const own: Record<string, string> = {
    first: "A first prayer recorded.",
    side1: "A day prayed alongside my circle.",
    side10: "Ten days prayed alongside my circle.",
    side50: "Fifty days prayed alongside my circle.",
    gather: "Everyone in the circle prayed on the same day.",
    unity: "Everyone in the circle prayed all five on the same day.",
    ramadan1: "A prayer in Ramadan.",
  };
  return (
    own[m.id] ??
    m.desc
      .slice(0, m.desc.indexOf(".") + 1)
      .replace(/, (on any days|in a row or not)/, "")
  );
}
export const shareText = (m: Milestone) => `${m.name}. ${shareLine(m)} ${HOST}`;

// Canvas cannot follow <use> into another file, so the two symbols are put in
// a document of their own.
async function medalArt(m: Milestone, size: number) {
  const response = await fetch("/saff-symbols.svg");
  if (!response.ok) throw new Error("Medal art unavailable");
  const source = await response.text();
  const inner = source
    .slice(source.indexOf("<defs>"), source.lastIndexOf("</svg>"))
    .replaceAll("sc-camel-std-deviation", "stdDeviation");
  const numbered = numberOf(m) ? 1 : 0;
  const box = 26 - 2 * numbered;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">${inner}` +
    `<use href="#${m.med}"/><use href="#${m.glyph}" x="${19 + numbered}" y="${14 - 2 * numbered}" width="${box}" height="${box}"/></svg>`;
  const image = new Image();
  image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  await image.decode();
  return image;
}
function pillars(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const each = width / 6.32;
  for (let i = 0; i < 5; i++) {
    const left = x + i * each * 1.33,
      top = y + TOPS[i] * height;
    c.beginPath();
    c.moveTo(left, y + height);
    c.lineTo(left, top + each / 2);
    c.arc(left + each / 2, top + each / 2, each / 2, Math.PI, 0);
    c.lineTo(left + each, y + height);
    c.closePath();
    c.fill();
  }
}
function lines(c: CanvasRenderingContext2D, text: string, width: number) {
  const out: string[] = [];
  for (const word of text.split(" ")) {
    const last = out[out.length - 1];
    if (last && c.measureText(last + " " + word).width <= width)
      out[out.length - 1] = last + " " + word;
    else out.push(word);
  }
  return out;
}

export async function drawMilestone(m: Milestone): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("Canvas unavailable");
  const size = 600,
    top = 170;
  const [art] = await Promise.all([
    medalArt(m, size),
    document.fonts.load("800 84px Bricolage", m.name),
    document.fonts.load("600 40px Manrope", m.desc),
    document.fonts.load("400 60px Amiri", "صفّ"),
  ]);
  const middle = WIDTH / 2;

  const sky = c.createLinearGradient(0, 0, 0, HEIGHT);
  sky.addColorStop(0, "#232a63");
  sky.addColorStop(0.55, "#121741");
  sky.addColorStop(1, "#0b0e29");
  c.fillStyle = sky;
  c.fillRect(0, 0, WIDTH, HEIGHT);
  const glow = c.createRadialGradient(middle, 470, 60, middle, 470, 640);
  glow.addColorStop(0, "rgba(245, 185, 66, 0.42)");
  glow.addColorStop(0.5, "rgba(245, 185, 66, 0.12)");
  glow.addColorStop(1, "rgba(245, 185, 66, 0)");
  c.fillStyle = glow;
  c.fillRect(0, 0, WIDTH, HEIGHT);
  // A few stars, always in the same places.
  c.fillStyle = "#fff6dc";
  for (let i = 0; i < 26; i++) {
    c.globalAlpha = 0.18 + ((i * 37) % 50) / 100;
    c.beginPath();
    c.arc(
      (i * 397 + 83) % WIDTH,
      (i * 211 + 47) % 620,
      1.6 + (i % 3) * 0.9,
      0,
      Math.PI * 2,
    );
    c.fill();
  }
  c.globalAlpha = 1;

  // The mark stands behind the medal as five pillars of light.
  const light = c.createLinearGradient(0, 150, 0, 800);
  light.addColorStop(0, "rgba(255, 211, 107, 0.34)");
  light.addColorStop(1, "rgba(255, 211, 107, 0)");
  c.fillStyle = light;
  pillars(c, 130, 110, 820, 690);

  c.drawImage(art, middle - size / 2, top, size, size);
  const number = numberOf(m);
  c.textAlign = "center";
  if (number) {
    // The same plate as MilestoneMedal, in its 64-unit box.
    const unit = size / 64,
      width = (10 + number.length * 7.4) * unit;
    c.beginPath();
    c.roundRect(
      middle - width / 2,
      top + 42 * unit,
      width,
      16 * unit,
      8 * unit,
    );
    c.fillStyle = "#fff6dc";
    c.fill();
    c.lineWidth = unit;
    c.strokeStyle = "#c4841a";
    c.stroke();
    c.fillStyle = "#3a2a0a";
    c.font = `800 ${12 * unit}px Bricolage, sans-serif`;
    c.fillText(number, middle, top + 54.2 * unit);
  }

  c.fillStyle = "#f6f2e9";
  c.font = "800 84px Bricolage, sans-serif";
  const name = lines(c, m.name, 880);
  let y = 895;
  for (const line of name) {
    c.fillText(line, middle, y);
    y += 92;
  }
  c.fillStyle = "#c9cdea";
  c.font = "600 40px Manrope, sans-serif";
  y -= 18;
  for (const line of lines(c, shareLine(m), 820)) {
    c.fillText(line, middle, y);
    y += 56;
  }

  // Saff's mark and name, and where to find it.
  c.font = "800 52px Bricolage, sans-serif";
  const saff = c.measureText("Saff").width;
  c.font = "400 60px Amiri, serif";
  const arabic = c.measureText("صفّ").width;
  let x = middle - (86 + 22 + saff + 18 + arabic) / 2;
  const gold = c.createLinearGradient(0, 1160, 0, 1240);
  gold.addColorStop(0, "#ffe9ae");
  gold.addColorStop(1, "#f5b942");
  c.fillStyle = gold;
  pillars(c, x, 1158, 86, 80);
  c.textAlign = "left";
  x += 86 + 22;
  c.fillStyle = "#f6f2e9";
  c.font = "800 52px Bricolage, sans-serif";
  c.fillText("Saff", x, 1234);
  c.fillStyle = "#f5b942";
  c.font = "400 60px Amiri, serif";
  c.fillText("صفّ", x + saff + 18, 1230);
  c.textAlign = "center";
  c.fillStyle = "#a7adcf";
  c.font = "600 32px Manrope, sans-serif";
  c.fillText(HOST, middle, 1296);

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Empty picture"))),
      "image/png",
    ),
  );
}

const fileName = (m: Milestone) => `saff-${m.id}.png`;
export function savePicture(m: Milestone, picture: Blob) {
  const url = URL.createObjectURL(picture),
    link = document.createElement("a");
  link.href = url;
  link.download = fileName(m);
  link.click();
  // Safari still reads it for a moment after the click.
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
// The device's share sheet, else a saved picture, else the words on the
// clipboard. "closed" when the person changed their mind.
export async function sharePicture(
  m: Milestone,
  picture: Blob | null,
): Promise<"shared" | "saved" | "copied" | "closed"> {
  if (picture) {
    const file = new File([picture], fileName(m), { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: m.name,
          text: shareText(m),
        });
        return "shared";
      } catch (e) {
        if ((e as Error).name === "AbortError") return "closed";
        console.warn("Sharing a picture failed", e);
      }
    }
    savePicture(m, picture);
    return "saved";
  }
  await navigator.clipboard.writeText(shareText(m));
  return "copied";
}
