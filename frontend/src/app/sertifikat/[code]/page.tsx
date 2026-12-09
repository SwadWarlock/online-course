import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PrintButton } from "@/components/print-button";
import { api } from "@/lib/api";
import { SITE_URL } from "@/lib/site";
import type { CertificateInfo } from "@/lib/types";
import { btnGhost, container } from "@/lib/ui";
import { t } from "@/lib/uz";

export const metadata: Metadata = { title: t.certificate.title, robots: { index: false } };

async function load(raw: string): Promise<CertificateInfo | null> {
  const res = await api<CertificateInfo>(`/certificates/${encodeURIComponent(raw)}`);
  return res.ok ? res.data : null;
}

export default function CertificatePage(props: PageProps<"/sertifikat/[code]">) {
  // params soʻrov paytida maʼlum boʻladi, shuning uchun Suspense ichida
  return (
    <Suspense fallback={<div className={`${container} max-w-4xl py-8`}><div className="h-96 animate-pulse rounded-3xl bg-line" aria-hidden /></div>}>
      <Certificate params={props.params} />
    </Suspense>
  );
}

async function Certificate({ params }: { params: PageProps<"/sertifikat/[code]">["params"] }) {
  const { code } = await params;
  const cert = await load(decodeURIComponent(code));
  if (!cert) notFound();

  return (
    <div className={`${container} max-w-4xl py-8 print:max-w-none print:p-0`}>
      <article
        aria-label={t.certificate.heading}
        data-testid="certificate"
        className="relative overflow-hidden rounded-3xl border-4 border-double border-brand bg-surface p-8 text-center shadow-lg sm:p-14 print:rounded-none print:border-brand print:shadow-none"
      >
        <p className="text-sm font-bold uppercase tracking-[0.3em] text-brand">{t.brand}</p>
        <h1 className="mt-4 text-3xl font-black tracking-tight sm:text-5xl">{t.certificate.heading}</h1>
        <p className="mt-8 text-muted">{t.certificate.certifies}</p>
        <p data-testid="certificate-student" className="mt-3 break-words text-3xl font-extrabold text-brand sm:text-4xl">
          {cert.studentName}
        </p>
        <p className="mt-6 text-muted">{t.certificate.completed}</p>
        <p data-testid="certificate-course" className="mt-3 break-words text-2xl font-bold sm:text-3xl">
          «{cert.courseTitle}»
        </p>
        <dl className="mx-auto mt-10 grid max-w-xl gap-4 text-left text-sm sm:grid-cols-3 sm:text-center">
          <div>
            <dt className="text-muted">{t.certificate.teacher}</dt>
            <dd className="font-semibold">{cert.teacherName}</dd>
          </div>
          <div>
            <dt className="text-muted">{t.certificate.issued}</dt>
            <dd className="font-semibold">{new Date(cert.issuedAt).toLocaleDateString("uz-UZ")}</dd>
          </div>
          <div>
            <dt className="text-muted">{t.certificate.code}</dt>
            <dd className="font-mono font-semibold" data-testid="certificate-code">
              {cert.code}
            </dd>
          </div>
        </dl>
        <p className="mt-8 text-xs text-muted">
          {t.certificate.verifyAt}: {SITE_URL}/sertifikat/{cert.code}
        </p>
        <p className="mt-4 inline-block rounded-full bg-good-soft px-4 py-1 text-sm font-semibold text-good print:hidden">✓ {t.certificate.verified}</p>
      </article>

      <div className="mt-6 flex flex-wrap justify-center gap-3 print:hidden">
        <PrintButton label={t.certificate.print} />
        {cert.courseSlug && (
          <Link href={`/kurslar/${cert.courseSlug}`} className={btnGhost}>
            {t.certificate.openCourse}
          </Link>
        )}
      </div>
    </div>
  );
}
