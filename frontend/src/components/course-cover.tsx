import { coverGradient } from "@/lib/cover";

/**
 * Kurs muqovasi: yuklangan rasm boʻlsa shu, boʻlmasa slug asosidagi gradient.
 * Bola elementlar (nom, yorliq) rasm ustida qora yarim-shaffof fonda oʻqiladi.
 */
export function CourseCover({
  slug,
  coverUrl,
  className,
  children,
}: {
  slug: string;
  coverUrl: string | null;
  className: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={`relative overflow-hidden ${className}`} style={{ background: coverGradient(slug) }} aria-hidden>
      {coverUrl && (
        // Oddiy <img>: rasm backenddan oʻzgarmas nom bilan, uzoq keshlanadi (next/image kerak emas)
        // eslint-disable-next-line @next/next/no-img-element
        <img src={coverUrl} alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover" />
      )}
      {coverUrl && <div className="absolute inset-0 bg-gradient-to-t from-black/45 to-transparent" />}
      <div className="relative flex h-full items-end justify-between p-4">{children}</div>
    </div>
  );
}
