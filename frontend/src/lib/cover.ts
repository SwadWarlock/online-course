/** Kurs muqovasi hali yuklanmagan: slug asosida bir xil gradient (har kursga oʻz rangi). */
export function coverGradient(slug: string): string {
  let h = 0;
  for (const ch of slug) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return `linear-gradient(135deg, hsl(${h} 70% 52%), hsl(${(h + 45) % 360} 72% 42%))`;
}

/** Kurs nomining bosh harflari (muqovada koʻrsatiladi) */
export function initials(title: string): string {
  const words = title.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
  return words.slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "K";
}
