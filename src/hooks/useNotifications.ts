import { useEffect, useState, useCallback } from "react";

export type Notification = {
    id: string;
    type: "facture_en_retard" | "devis_expire" | "stock_bas" | "paiement_reçu" | "limite_plan";
    titre: string;
    message: string;
    lu: boolean;
    lien?: string;
    createdAt: string;
};

const CLE_LUES = "enit-notifications-lues";
const MAX_LUES = 200;

function lireLues(): string[] {
    try {
        const brut = window.localStorage.getItem(CLE_LUES);
        const liste: unknown = brut ? JSON.parse(brut) : [];
        return Array.isArray(liste) ? liste.filter((x): x is string => typeof x === "string") : [];
    } catch {
        return [];
    }
}

function ecrireLues(ids: string[]) {
    try {
        window.localStorage.setItem(CLE_LUES, JSON.stringify(ids.slice(-MAX_LUES)));
    } catch {
        // stockage indisponible (navigation privée…) : l'état « lu » ne sera pas conservé
    }
}

export function useNotifications() {
    const [notifications, setNotifications] =
    useState<Notification[]>([]);
    const [chargement,setChargement]= useState(true);

    const charger = useCallback(async () =>{
        try{
            const res = await fetch("/api/notifications", { cache: "no-store"});
            if (!res.ok) return;
            const data = await res.json() as {notifications: Notification[]};
            // Les notifications sont calculées à la volée : l'état « lu » est gardé sur cet appareil.
            const lues = new Set(lireLues());
            setNotifications((data.notifications ?? []).map((n) => ({ ...n, lu: n.lu || lues.has(n.id) })));

        } catch {

        } finally {
            setChargement(false);
        }
    },[]);

    useEffect(() => {
        void charger();

        const interval = setInterval(() => void charger(), 2 * 60 * 1000);
        return () => clearInterval(interval);
    }, [charger]);

    const marquerLu = useCallback(async (id: string)=>{
        setNotifications((prev) =>
            prev.map((n)=> (n.id === id ? { ...n, lu: true} :n))
        );
        ecrireLues([...lireLues().filter((x) => x !== id), id]);
    }, []);

    const marquerTousLus = useCallback(async () => {
        setNotifications((prev) => {
            ecrireLues([...lireLues(), ...prev.map((n) => n.id)]);
            return prev.map((n) =>({ ...n, lu: true}));
        });
    }, []);

    const nonLus = notifications.filter((n) => !n.lu).length;

    return { notifications, nonLus, chargement, marquerLu, marquerTousLus, recharger: charger};
}