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

export function useNotifications() {
    const [notifications, setNotifications] =
    useState<Notification[]>([]);
    const [chargement,setChargement]= useState(true);

    const charger = useCallback(async () =>{
        try{
            const res = await fetch("/api/notifications", { cache: "no-store"});
            if (!res.ok) return;
            const data = await res.json() as {notifications: Notification[]};
            setNotifications(data.notifications ?? []);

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
        await fetch(`/api/notifications/${id}/lire`, { method: "PATCH"});
    }, []);

    const marquerTousLus = useCallback(async () => {
        setNotifications((prev) => prev.map((n) =>({ ...n, lu: true})));
        await fetch("/api/notifications/lire-tout", {method: "PATCH"});
    }, []);

    const nonLus = notifications.filter((n) => !n.lu).length;

    return { notifications, nonLus, chargement, marquerLu, marquerTousLus, recharger: charger};
}