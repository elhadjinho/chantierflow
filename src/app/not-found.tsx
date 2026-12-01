"use client";
import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F4F5F7] px-4 text-center">
      <div className="mb-6 flex h-24 w-24 items-center justify-center rounded-3xl bg-white shadow-sm text-5xl">
        🏗️
      </div>
      <h1 className="text-6xl font-black text-[#0F172A]">404</h1>
      <h2 className="mt-4 text-xl font-bold text-[#0F172A]">
        Cette page n&apos;existe pas
      </h2>
      <p className="mt-3 max-w-sm text-sm text-[#687771]">
        La page que vous cherchez a peut-être été déplacée ou supprimée.
      </p>
      <div className="mt-8 flex gap-4">
        <Link
          href="/"
          className="rounded-xl bg-[#0F172A] px-6 py-3 text-sm font-bold text-white hover:bg-[#24564D]"
        >
          Retour au tableau de bord
        </Link>
        <Link
          href="/chantiers"
          className="rounded-xl border border-[#DCE3DA] bg-white px-6 py-3 text-sm font-semibold text-[#334155] hover:bg-[#F1F5F9]"
        >
          Voir les chantiers
        </Link>
      </div>
    </div>
  );
}