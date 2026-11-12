"use client";
 
import { useState, useRef, useEffect } from "react";
import { useNotifications, type Notification } from "../hooks/useNotifications";
 
const ICONES: Record<string, string> = {
  facture_en_retard: "??",
  devis_expire: "??",
  stock_bas: "??",
  paiement_reçu: "??",
  limite_plan: "??",
};
 
export default function NotificationBell() {
  const { notifications, nonLus, marquerLu, marquerTousLus } = useNotifications();
  const [ouvert, setOuvert] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
 
  // Ferme le panneau si on clique en dehors
  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOuvert(false);
      }
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);
 
  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOuvert((o) => !o)}
        className="relative rounded-xl p-2 text-[#5A6E65] hover:bg-[#EBF0E8] transition"
        aria-label="Notifications"
      >
        <span className="text-xl">??</span>
        {nonLus > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white">
            {nonLus > 9 ? "9+" : nonLus}
          </span>
        )}
      </button>
 
      {ouvert && (
        <div className="absolute right-0 top-full z-50 mt-2 w-80 rounded-2xl border border-[#E6E8DF] bg-white shadow-xl">
          {/* En-tête */}
          <div className="flex items-center justify-between border-b border-[#E6E8DF] px-4 py-3">
            <span className="text-sm font-semibold text-[#1A2E28]">
              Notifications {nonLus > 0 && <span className="ml-1 rounded-full bg-rose-100 px-2 text-xs text-rose-700">{nonLus}</span>}
            </span>
            {nonLus > 0 && (
              <button
                onClick={() => void marquerTousLus()}
                className="text-xs text-[#5A6E65] hover:text-[#1A2E28]"
              >
                Tout marquer lu
              </button>
            )}
          </div>
 
          {/* Liste */}
          <div className="max-h-96 overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="p-6 text-center text-sm text-[#9AA8A2]">
                Aucune notification ??
              </p>
            ) : (
              notifications.map((notif) => (
                <NotifItem key={notif.id} notif={notif} onLu={marquerLu} onClose={() => setOuvert(false)} />
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
 
function NotifItem({
  notif,
  onLu,
  onClose,
}: {
  notif: Notification;
  onLu: (id: string) => void;
  onClose: () => void;
}) {
  function handleClick() {
    if (!notif.lu) onLu(notif.id);
    onClose();
    if (notif.lien) window.location.href = notif.lien;
  }
 
  return (
    <button
      onClick={handleClick}
      className={`flex w-full gap-3 px-4 py-3 text-left transition hover:bg-[#F4F6F0] ${
        !notif.lu ? "bg-blue-50/40" : ""
      }`}
    >
      <span className="mt-0.5 text-lg">{ICONES[notif.type] ?? "??"}</span>
      <div className="min-w-0 flex-1">
        <p className={`text-sm font-medium ${notif.lu ? "text-[#5A6E65]" : "text-[#1A2E28]"}`}>
          {notif.titre}
        </p>
        <p className="mt-0.5 text-xs text-[#9AA8A2] line-clamp-2">{notif.message}</p>
      </div>
      {!notif.lu && (
        <span className="mt-1.5 h-2 w-2 flex-shrink-0 rounded-full bg-blue-500" />
      )}
    </button>
  );
}
