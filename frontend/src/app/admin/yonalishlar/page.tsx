import type { Metadata } from "next";
import { Suspense } from "react";
import { CategoryForm } from "@/components/admin/actions";
import { api } from "@/lib/api";
import { requireAdmin } from "@/lib/session";
import type { Category } from "@/lib/types";
import { card, container } from "@/lib/ui";
import { t } from "@/lib/uz";

export const metadata: Metadata = { title: t.admin.nav.categories };

export default function AdminCategoriesPage() {
  return (
    <div className={`${container} space-y-6 py-8`}>
      <h1 className="text-3xl font-black tracking-tight">{t.admin.nav.categories}</h1>
      <Suspense fallback={<div className="h-40 animate-pulse rounded-2xl bg-line" aria-hidden />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  await requireAdmin("/admin/yonalishlar");
  // Keshsiz: yangi qoʻshilgan yoʻnalish darhol koʻrinishi kerak (ommaviy roʻyxat keshlanadi)
  const res = await api<Category[]>("/catalog/categories");
  const categories = res.ok ? res.data : [];

  return (
    <>
      <CategoryForm />
      {categories.length === 0 ? (
        <p className={`${card} p-6 text-center text-muted`}>{t.admin.empty}</p>
      ) : (
        <ul className={`${card} divide-y divide-line`}>
          {categories.map((c) => (
            <li key={c.id} className="flex items-baseline gap-3 p-4">
              <span className="font-semibold">{c.name}</span>
              <span className="font-mono text-sm text-muted">{c.slug}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
