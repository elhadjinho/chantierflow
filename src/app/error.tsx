"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Erreur application :", error);
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F4F5F7] px-4 text-center">
      <div className="mb-6 flex h-24 w-24 items-center justify-center rounded-3xl bg-white shadow-sm text-5xl">
        ⚠️
      </div>
      <h1 className="text-4xl font-black text-[#0F172A]">
        Une erreur est survenue
      </h1>
      <p className="mt-3 max-w-sm text-sm text-[#687771]">
        Quelque chose s&apos;est mal passé. Notre équipe a été notifiée.
        {error.digest && (
          <span className="mt-1 block font-mono text-xs text-[#94A3B8]">
            Référence : {error.digest}
          </span>
        )}
      </p>
      <div className="mt-8 flex gap-4">
        <button
          onClick={reset}
          className="rounded-xl bg-[#0F172A] px-6 py-3 text-sm font-bold text-white hover:bg-[#24564D]"
        >
          Réessayer
        </button>
        <Link
          href="/"
          className="rounded-xl border border-[#DCE3DA] bg-white px-6 py-3 text-sm font-semibold text-[#334155] hover:bg-[#F1F5F9]"
        >
          Tableau de bord
        </Link>
      </div>
    </div>
  );
}