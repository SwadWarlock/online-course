import { ImageResponse } from "next/og";
import { api } from "@/lib/api";
import type { CertificateInfo } from "@/lib/types";
import { t } from "@/lib/uz";

export const alt = t.certificate.heading;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Standart shrift modifikator belgilarini (ʻ, ʼ) bilmaydi: oddiy tutuq belgisiga almashtiramiz
const plain = (s: string) => s.replace(/[ʻʼ‘’`]/g, "'");

export default async function Image({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const res = await api<CertificateInfo>(`/certificates/${encodeURIComponent(decodeURIComponent(code))}`);
  const cert = res.ok ? res.data : null;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 64, color: "#1e1b4b", background: "linear-gradient(135deg,#eef2ff,#e0f2fe)", border: "16px solid #4f46e5" }}>
        <div style={{ fontSize: 30, letterSpacing: 8, color: "#4f46e5", fontWeight: 700 }}>{plain(t.brand).toUpperCase()}</div>
        <div style={{ fontSize: 56, fontWeight: 800, marginTop: 24 }}>{plain(t.certificate.heading)}</div>
        <div style={{ fontSize: 48, fontWeight: 800, color: "#4f46e5", marginTop: 36 }}>{plain(cert?.studentName ?? "")}</div>
        <div style={{ fontSize: 34, marginTop: 24, textAlign: "center" }}>{plain(cert ? `«${cert.courseTitle}»`.slice(0, 90) : "")}</div>
      </div>
    ),
    size,
  );
}
