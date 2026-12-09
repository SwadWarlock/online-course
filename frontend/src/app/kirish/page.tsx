import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginForm } from "@/components/login-form";
import { safeNext } from "@/lib/format";
import { first } from "@/lib/search-params";
import { getUser } from "@/lib/session";
import { container } from "@/lib/ui";
import { t } from "@/lib/uz";

export const metadata: Metadata = { title: t.login.title, robots: { index: false } };

export default function LoginPage(props: PageProps<"/kirish">) {
  return (
    <div className={`${container} py-12`}>
      <Suspense fallback={<div className="mx-auto h-80 max-w-md animate-pulse rounded-2xl bg-line" aria-hidden />}>
        <LoginContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function LoginContent({ searchParams }: { searchParams: PageProps<"/kirish">["searchParams"] }) {
  const sp = await searchParams;
  const next = first(sp.next);
  // Allaqachon kirgan foydalanuvchi kirish sahifasida qolmaydi
  if (await getUser()) redirect(safeNext(next));
  return <LoginForm next={next} />;
}
