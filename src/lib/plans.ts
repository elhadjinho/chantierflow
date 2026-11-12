
export const PLANS = {
    gratuit: {
        nom: "Gratuit",
        prix: 0,
        limites: {
            clients: 5,
            chantiers: 3,
            devis: 10,
            factures: 10,
            membres: 1,
        },
        fonctionnalites: [
            "5 clients",
            "3 chantiers actifs",
            "10 devis / 10 factures",
            "1 utilisateur",
            "PDF illimités",
        ],
    },

    pro: {
        nom: "Pro",
        prixMensuel: 29,
        prixAnnuel: 290,
        limites: {
            clients: 120,
            chantiers: 50,
            devis: 500,
            factures: 500,
            membres: 5,
        },
        fonctionnalites: [
            "100 clients",
            "50 chantiers actifs",
            "Devis et factures illimités",
            "5 membres d'équipe",
            "Envoi par e-mail",
            "Rapports avancés",
            "Support prioritaire",
        ],
    },

    business: {
        nom: "Business",
        prixMensuel: 79,
        prixAnnuel: 790,
        limites: {
            clients: Infinity,
            chantiers: Infinity,
            devis: Infinity,
            factures: Infinity,
            membres: Infinity,
        },
        fonctionnalites: [
            "Clients illimités",
            "Chantiers illimités",
            "Membres illimités",
            "Acomptes et situations de travaux",
            "Export comptable FEC",
            "Accès API",
            "Support dédié",
        ],
    },
} as const;

export type NomPlan = keyof typeof PLANS;

export function estDansPlan(
    plan: NomPlan,
    fonctionnalite: keyof typeof PLANS.gratuit.limites,
    valeur: number
): boolean {
    const limite = PLANS[plan].limites[fonctionnalite];
    return valeur < limite;
}
