import { ImageResponse } from "next/og";
import { getCourseBySlug } from "@/lib/data";
import { t } from "@/lib/uz";

export const alt = t.brand;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Standart shrift modifikator belgilarini (ʻ, ʼ) bilmaydi: oddiy tutuq belgisiga almashtiramiz
const plain = (s: string) => s.replace(/[ʻʼ‘’`]/g, "'");

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const course = await getCourseBySlug(slug);
  const title = plain(course?.title ?? t.brand).slice(0, 110);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, color: "white", background: "linear-gradient(135deg,#4f46e5,#0ea5e9)" }}>
        <div style={{ fontSize: 36, fontWeight: 700, opacity: 0.9 }}>{plain(t.brand)}</div>
        <div style={{ fontSize: 68, fontWeight: 800, lineHeight: 1.1 }}>{title}</div>
        <div style={{ fontSize: 30, opacity: 0.9 }}>{plain(course?.teacher.name ?? "")}</div>
      </div>
    ),
    size,
  );
}
