import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { TopUpForm } from "@/components/wallet/topup-form";
import { CopyButton } from "@/components/wallet/copy-button";
import { formatSom, safeNext } from "@/lib/format";
import { first } from "@/lib/search-params";
import { api } from "@/lib/api";
import { getToken, requireUser } from "@/lib/session";
import type { PaymentInfo, TopUpRow } from "@/lib/types";
import { btnGhost, card, container } from "@/lib/ui";
import { t } from "@/lib/uz";

export const metadata: Metadata = { title: t.wallet.title, robots: { index: false } };

const BADGE = {
  PENDING: "bg-brand-soft text-brand",
  APPROVED: "bg-good-soft text-good",
  REJECTED: "bg-bad-soft text-bad",
} as const;

export default function WalletPage(props: PageProps<"/hamyon">) {
  return (
    <div className={`${container} space-y-6 py-8`}>
      <h1 className="text-3xl font-black tracking-tight sm:text-4xl">{t.wallet.title}</h1>
      <Suspense fallback={<div className="h-72 animate-pulse rounded-2xl bg-line" aria-hidden />}>
        <Content searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/hamyon">["searchParams"] }) {
  const sp = await searchParams;
  const needRaw = Number(first(sp.need));
  const need = Number.isInteger(needRaw) && needRaw > 0 && needRaw <= 50_000_000 ? needRaw : undefined;
  const back = first(sp.next) ? safeNext(first(sp.next), "") : "";

  const user = await requireUser("/hamyon");
  const token = await getToken();
  const [infoRes, listRes] = await Promise.all([
    api<PaymentInfo>("/wallet/info", { token }),
    api<TopUpRow[]>("/wallet/topups/mine", { token }),
  ]);
  const info = infoRes.ok ? infoRes.data : null;
  const topUps = listRes.ok ? listRes.data : [];

  return (
    <>
      <div className={`${card} flex flex-wrap items-center justify-between gap-4 p-6`}>
        <div>
          <p className="text-sm text-muted">{t.wallet.balance}</p>
          <p className="text-4xl font-black tabular-nums" data-testid="wallet-balance">
            {formatSom(user.balance)}
          </p>
        </div>
        {back && (
          <Link href={back} className={btnGhost}>
            ← {t.wallet.backToCourse}
          </Link>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className={`${card} space-y-4 p-6`}>
          <h2 className="text-xl font-extrabold">{t.wallet.howTitle}</h2>
          <ol className="list-decimal space-y-1 pl-5 text-muted">
            <li>{t.wallet.step1}</li>
            <li>{t.wallet.step2}</li>
            <li>{t.wallet.step3}</li>
          </ol>

          {info?.configured ? (
            <div className="space-y-3 rounded-xl bg-brand-soft p-4">
              <div>
                <p className="text-xs text-muted">{t.wallet.cardNumber}</p>
                <p className="text-2xl font-black tracking-wider tabular-nums" data-testid="card-number">
                  {info.card.number}
                </p>
              </div>
              {info.card.holder && (
                <div>
                  <p className="text-xs text-muted">{t.wallet.cardHolder}</p>
                  <p className="font-semibold">
                    {info.card.holder}
                    {info.card.bank && <span className="text-muted"> · {info.card.bank}</span>}
                  </p>
                </div>
              )}
              {info.note && <p className="text-sm">{info.note}</p>}
              <CopyButton value={info.card.number} />
            </div>
          ) : (
            <p className="rounded-xl bg-bad-soft px-4 py-3 text-sm font-semibold text-bad">{t.wallet.notConfigured}</p>
          )}
        </section>

        {info && <TopUpForm min={info.min} max={info.max} need={need} />}
      </div>

      <section className="space-y-3">
        <h2 className="text-xl font-extrabold">{t.wallet.history}</h2>
        {topUps.length === 0 ? (
          <p className={`${card} p-6 text-center text-muted`}>{t.wallet.noHistory}</p>
        ) : (
          <ul className={`${card} divide-y divide-line`}>
            {topUps.map((r) => (
              <li key={r.id} className="space-y-1 p-4">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-lg font-bold tabular-nums">{formatSom(r.amount)}</span>
                  <span className={`rounded-full px-3 py-1 text-xs font-bold ${BADGE[r.status]}`}>{t.wallet.statuses[r.status]}</span>
                  <span className="text-sm text-muted">{new Date(r.createdAt).toLocaleDateString("uz-UZ")}</span>
                  <a href={`/api/receipt/${r.id}`} target="_blank" rel="noopener noreferrer" className="ml-auto text-sm font-semibold text-brand underline">
                    {t.wallet.viewReceipt}
                  </a>
                </div>
                {r.status === "APPROVED" && r.creditedAmount !== null && (
                  <p className="text-sm text-good">
                    {t.wallet.credited}: {formatSom(r.creditedAmount)}
                  </p>
                )}
                {r.rejectionReason && (
                  <p className="text-sm text-bad">
                    {t.admin.reason}: {r.rejectionReason}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
