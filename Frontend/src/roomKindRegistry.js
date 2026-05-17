/**
 * Room Kind Registry — single source of truth for all room-type configuration.
 *
 * Every room-aware surface (board, estimate, prompt, dossier, planner, persistence)
 * should resolve room behavior from this registry instead of hard-coding kitchen/bathroom branches.
 */

import { getRoomKindDefinition, getRoomKindFamily, normalizeEstimateRoomKind } from "./roomKindMetadata.js";

// Set of supported room kinds for O(1) lookups in isSupportedProjectRoomKind
const SUPPORTED_SET = new Set(["kitchen", "bathroom", "powder-room", "laundry", "mudroom", "kitchenette", "bedroom", "living-room"]);

// ─── Supported room kinds for project creation ───────────────────────────────
export const SUPPORTED_PROJECT_ROOM_KINDS = Object.freeze([
    "kitchen",
    "bathroom",
    "powder-room",
    "laundry",
    "mudroom",
    "kitchenette",
    "bedroom",
    "living-room"
]);

// ─── Room kind → material board category whitelist ───────────────────────────
// Each room defines the categories that appear on its material board.

const BOARD_CATEGORIES = Object.freeze({
    kitchen: [
        "Armoires", "Comptoirs", "Dosserets", "Plancher", "Évier", "Robinetterie",
        "Hotte", "Éclairage", "Poignées", "Ventilation", "Micro-ondes", "Plaque chauffante"
    ],
    bathroom: [
        "Meuble lavabo", "Lavabo", "Comptoir lavabo", "Tuiles murales", "Plancher",
        "Miroir", "Pharmacie", "Robinetterie", "Douche", "Bain",
        "Porte-serviette", "Éclairage", "Ventilation", "Toilette"
    ],
    "powder-room": [
        "Meuble lavabo", "Lavabo", "Comptoir lavabo", "Miroir", "Robinetterie",
        "Plancher", "Éclairage", "Toilette", "Porte-serviette"
    ],
    laundry: [
        "Armoires", "Comptoirs", "Plancher", "Évier", "Robinetterie",
        "Éclairage", "Rangement", "Ventilation"
    ],
    mudroom: [
        "Plancher", "Rangement", "Crochets et patères", "Banc",
        "Éclairage", "Peinture murale"
    ],
    kitchenette: [
        "Armoires", "Comptoirs", "Dosserets", "Évier", "Robinetterie",
        "Éclairage", "Plancher", "Poignées"
    ],
    bedroom: [
        "Plancher", "Peinture murale", "Éclairage", "Moulures et plinthes",
        "Garde-robe", "Fenêtres", "Store ou rideaux"
    ],
    "living-room": [
        "Plancher", "Peinture murale", "Éclairage", "Moulures et plinthes",
        "Foyer", "Fenêtres", "Store ou rideaux", "Rangement intégré"
    ]
});

// ─── Room kind → tracked material accessory configs ──────────────────────────
// These are categories that appear in the tracked-material linking UI.

const ACCESSORY_CONFIGS = Object.freeze({
    kitchen: [
        { categoryName: "Ventilation", priceLabel: "" },
        { categoryName: "Micro-ondes", priceLabel: "" },
        { categoryName: "Plaque chauffante", priceLabel: "" },
        { categoryName: "Hotte", priceLabel: "" },
        { categoryName: "Robinetterie", priceLabel: "" },
        { categoryName: "Évier", priceLabel: "" },
        { categoryName: "Éclairage", priceLabel: "" },
        { categoryName: "Poignées", priceLabel: "" }
    ],
    bathroom: [
        { categoryName: "Miroir", priceLabel: "" },
        { categoryName: "Pharmacie", priceLabel: "" },
        { categoryName: "Porte-serviette", priceLabel: "" },
        { categoryName: "Ventilation", priceLabel: "" },
        { categoryName: "Robinetterie", priceLabel: "" },
        { categoryName: "Toilette", priceLabel: "" },
        { categoryName: "Douche", priceLabel: "" },
        { categoryName: "Bain", priceLabel: "" },
        { categoryName: "Éclairage", priceLabel: "" }
    ],
    "powder-room": [
        { categoryName: "Miroir", priceLabel: "" },
        { categoryName: "Robinetterie", priceLabel: "" },
        { categoryName: "Toilette", priceLabel: "" },
        { categoryName: "Éclairage", priceLabel: "" },
        { categoryName: "Porte-serviette", priceLabel: "" }
    ],
    laundry: [
        { categoryName: "Robinetterie", priceLabel: "" },
        { categoryName: "Évier", priceLabel: "" },
        { categoryName: "Éclairage", priceLabel: "" },
        { categoryName: "Rangement", priceLabel: "" },
        { categoryName: "Ventilation", priceLabel: "" }
    ],
    mudroom: [
        { categoryName: "Crochets et patères", priceLabel: "" },
        { categoryName: "Éclairage", priceLabel: "" },
        { categoryName: "Rangement", priceLabel: "" }
    ],
    kitchenette: [
        { categoryName: "Robinetterie", priceLabel: "" },
        { categoryName: "Évier", priceLabel: "" },
        { categoryName: "Éclairage", priceLabel: "" },
        { categoryName: "Poignées", priceLabel: "" }
    ],
    bedroom: [
        { categoryName: "Éclairage", priceLabel: "" },
        { categoryName: "Store ou rideaux", priceLabel: "" },
        { categoryName: "Garde-robe", priceLabel: "" }
    ],
    "living-room": [
        { categoryName: "Éclairage", priceLabel: "" },
        { categoryName: "Store ou rideaux", priceLabel: "" },
        { categoryName: "Foyer", priceLabel: "" },
        { categoryName: "Rangement intégré", priceLabel: "" }
    ]
});

// ─── Room kind → modification scope map ──────────────────────────────────────
// Defines which elements can be modified and their associated material/labor labels.

const MODIFICATION_SCOPE = Object.freeze({
    kitchen: {
        Armoires: {
            materialLabels: ["Armoires"],
            laborAdjustments: [{ label: "Installation armoires", factor: 1 }, { label: "Démolition armoires", factor: 0.3 }]
        },
        Comptoirs: {
            materialLabels: ["Comptoirs"],
            laborAdjustments: [{ label: "Installation comptoirs", factor: 1 }, { label: "Découpes et ajustements", factor: 0.2 }]
        },
        Dosseret: {
            materialLabels: ["Dosserets"],
            laborAdjustments: [{ label: "Installation dosseret", factor: 1 }]
        },
        Plancher: {
            materialLabels: ["Plancher"],
            laborAdjustments: [{ label: "Installation plancher", factor: 1 }, { label: "Préparation sous-plancher", factor: 0.3 }]
        },
        Évier: {
            materialLabels: ["Évier"],
            laborAdjustments: [{ label: "Installation évier", factor: 1 }, { label: "Plomberie évier", factor: 0.5 }]
        },
        Robinetterie: {
            materialLabels: ["Robinetterie"],
            laborAdjustments: [{ label: "Installation robinetterie", factor: 1 }]
        },
        Hotte: {
            materialLabels: ["Hotte"],
            laborAdjustments: [{ label: "Installation hotte", factor: 1 }]
        },
        Éclairage: {
            materialLabels: ["Éclairage"],
            laborAdjustments: [{ label: "Installation éclairage", factor: 1 }]
        }
    },
    bathroom: {
        "Meuble lavabo": {
            materialLabels: ["Meuble lavabo"],
            laborAdjustments: [{ label: "Installation meuble lavabo", factor: 1 }, { label: "Plomberie lavabo", factor: 0.5 }]
        },
        Lavabo: {
            materialLabels: ["Lavabo"],
            laborAdjustments: [{ label: "Installation lavabo", factor: 1 }]
        },
        "Comptoir lavabo": {
            materialLabels: ["Comptoir lavabo"],
            laborAdjustments: [{ label: "Installation comptoir lavabo", factor: 1 }]
        },
        "Tuiles murales": {
            materialLabels: ["Tuiles murales"],
            laborAdjustments: [{ label: "Pose tuiles murales", factor: 1 }, { label: "Préparation murs", factor: 0.3 }]
        },
        Plancher: {
            materialLabels: ["Plancher"],
            laborAdjustments: [{ label: "Pose plancher céramique", factor: 1 }, { label: "Préparation sous-plancher", factor: 0.3 }]
        },
        Douche: {
            materialLabels: ["Douche"],
            laborAdjustments: [{ label: "Installation douche", factor: 1 }, { label: "Plomberie douche", factor: 0.6 }]
        },
        Bain: {
            materialLabels: ["Bain"],
            laborAdjustments: [{ label: "Installation bain", factor: 1 }, { label: "Plomberie bain", factor: 0.5 }]
        },
        Robinetterie: {
            materialLabels: ["Robinetterie"],
            laborAdjustments: [{ label: "Installation robinetterie", factor: 1 }]
        },
        Toilette: {
            materialLabels: ["Toilette"],
            laborAdjustments: [{ label: "Installation toilette", factor: 1 }, { label: "Plomberie toilette", factor: 0.3 }]
        },
        Éclairage: {
            materialLabels: ["Éclairage"],
            laborAdjustments: [{ label: "Installation éclairage", factor: 1 }]
        }
    },
    "powder-room": {
        "Meuble lavabo": {
            materialLabels: ["Meuble lavabo"],
            laborAdjustments: [{ label: "Installation meuble lavabo", factor: 1 }, { label: "Plomberie lavabo", factor: 0.5 }]
        },
        Lavabo: {
            materialLabels: ["Lavabo"],
            laborAdjustments: [{ label: "Installation lavabo", factor: 1 }]
        },
        Robinetterie: {
            materialLabels: ["Robinetterie"],
            laborAdjustments: [{ label: "Installation robinetterie", factor: 1 }]
        },
        Toilette: {
            materialLabels: ["Toilette"],
            laborAdjustments: [{ label: "Installation toilette", factor: 1 }, { label: "Plomberie toilette", factor: 0.3 }]
        },
        Plancher: {
            materialLabels: ["Plancher"],
            laborAdjustments: [{ label: "Pose plancher céramique", factor: 1 }]
        },
        Miroir: {
            materialLabels: ["Miroir"],
            laborAdjustments: [{ label: "Installation miroir", factor: 1 }]
        },
        Éclairage: {
            materialLabels: ["Éclairage"],
            laborAdjustments: [{ label: "Installation éclairage", factor: 1 }]
        }
    },
    laundry: {
        Armoires: {
            materialLabels: ["Armoires"],
            laborAdjustments: [{ label: "Installation armoires", factor: 1 }]
        },
        Comptoirs: {
            materialLabels: ["Comptoirs"],
            laborAdjustments: [{ label: "Installation comptoirs", factor: 1 }]
        },
        Plancher: {
            materialLabels: ["Plancher"],
            laborAdjustments: [{ label: "Installation plancher", factor: 1 }, { label: "Préparation sous-plancher", factor: 0.2 }]
        },
        Évier: {
            materialLabels: ["Évier"],
            laborAdjustments: [{ label: "Installation évier utilitaire", factor: 1 }, { label: "Plomberie évier", factor: 0.4 }]
        },
        Robinetterie: {
            materialLabels: ["Robinetterie"],
            laborAdjustments: [{ label: "Installation robinetterie", factor: 1 }]
        },
        Rangement: {
            materialLabels: ["Rangement"],
            laborAdjustments: [{ label: "Installation rangement", factor: 1 }]
        },
        Éclairage: {
            materialLabels: ["Éclairage"],
            laborAdjustments: [{ label: "Installation éclairage", factor: 1 }]
        }
    },
    mudroom: {
        Plancher: {
            materialLabels: ["Plancher"],
            laborAdjustments: [{ label: "Installation plancher", factor: 1 }]
        },
        Rangement: {
            materialLabels: ["Rangement"],
            laborAdjustments: [{ label: "Installation rangement", factor: 1 }]
        },
        "Crochets et patères": {
            materialLabels: ["Crochets et patères"],
            laborAdjustments: [{ label: "Installation accessoires muraux", factor: 1 }]
        },
        Banc: {
            materialLabels: ["Banc"],
            laborAdjustments: [{ label: "Installation banc", factor: 1 }]
        },
        "Peinture murale": {
            materialLabels: ["Peinture murale"],
            laborAdjustments: [{ label: "Peinture", factor: 1 }]
        },
        Éclairage: {
            materialLabels: ["Éclairage"],
            laborAdjustments: [{ label: "Installation éclairage", factor: 1 }]
        }
    },
    kitchenette: {
        Armoires: {
            materialLabels: ["Armoires"],
            laborAdjustments: [{ label: "Installation armoires compactes", factor: 0.7 }, { label: "Démolition armoires", factor: 0.2 }]
        },
        Comptoirs: {
            materialLabels: ["Comptoirs"],
            laborAdjustments: [{ label: "Installation comptoirs", factor: 0.8 }]
        },
        Dosseret: {
            materialLabels: ["Dosserets"],
            laborAdjustments: [{ label: "Installation dosseret", factor: 0.8 }]
        },
        Plancher: {
            materialLabels: ["Plancher"],
            laborAdjustments: [{ label: "Installation plancher", factor: 1 }]
        },
        Évier: {
            materialLabels: ["Évier"],
            laborAdjustments: [{ label: "Installation évier", factor: 1 }, { label: "Plomberie évier", factor: 0.5 }]
        },
        Robinetterie: {
            materialLabels: ["Robinetterie"],
            laborAdjustments: [{ label: "Installation robinetterie", factor: 1 }]
        },
        Éclairage: {
            materialLabels: ["Éclairage"],
            laborAdjustments: [{ label: "Installation éclairage", factor: 1 }]
        }
    },
    bedroom: {
        Plancher: {
            materialLabels: ["Plancher"],
            laborAdjustments: [{ label: "Installation plancher", factor: 1 }, { label: "Préparation sous-plancher", factor: 0.2 }]
        },
        "Peinture murale": {
            materialLabels: ["Peinture murale"],
            laborAdjustments: [{ label: "Peinture murs et plafond", factor: 1 }]
        },
        "Moulures et plinthes": {
            materialLabels: ["Moulures et plinthes"],
            laborAdjustments: [{ label: "Installation moulures", factor: 1 }]
        },
        "Garde-robe": {
            materialLabels: ["Garde-robe"],
            laborAdjustments: [{ label: "Installation garde-robe", factor: 1 }]
        },
        Éclairage: {
            materialLabels: ["Éclairage"],
            laborAdjustments: [{ label: "Installation éclairage", factor: 1 }]
        },
        Fenêtres: {
            materialLabels: ["Fenêtres"],
            laborAdjustments: [{ label: "Installation fenêtres", factor: 1 }]
        }
    },
    "living-room": {
        Plancher: {
            materialLabels: ["Plancher"],
            laborAdjustments: [{ label: "Installation plancher", factor: 1 }, { label: "Préparation sous-plancher", factor: 0.2 }]
        },
        "Peinture murale": {
            materialLabels: ["Peinture murale"],
            laborAdjustments: [{ label: "Peinture murs et plafond", factor: 1 }]
        },
        "Moulures et plinthes": {
            materialLabels: ["Moulures et plinthes"],
            laborAdjustments: [{ label: "Installation moulures", factor: 1 }]
        },
        Foyer: {
            materialLabels: ["Foyer"],
            laborAdjustments: [{ label: "Installation foyer", factor: 1 }, { label: "Raccordement gaz ou électrique", factor: 0.4 }]
        },
        "Rangement intégré": {
            materialLabels: ["Rangement intégré"],
            laborAdjustments: [{ label: "Installation rangement intégré", factor: 1 }]
        },
        Éclairage: {
            materialLabels: ["Éclairage"],
            laborAdjustments: [{ label: "Installation éclairage", factor: 1 }]
        },
        Fenêtres: {
            materialLabels: ["Fenêtres"],
            laborAdjustments: [{ label: "Installation fenêtres", factor: 1 }]
        }
    }
});

// ─── Room kind → cost reference book ─────────────────────────────────────────
// Material allowances and labor rates by room kind and quality tier.

const COST_REFERENCES = Object.freeze({
    kitchen: {
        sourceLabel: "Moyennes Grand Montréal 2024-2025 — cuisine",
        materialAllowances: {
            Armoires: { default: { low: 6000, high: 14000 } },
            Comptoirs: { default: { low: 1800, high: 4000 } },
            Dosserets: { default: { low: 500, high: 1500 } },
            Plancher: { default: { low: 1200, high: 3000 } },
            Évier: { default: { low: 350, high: 1200 } },
            Robinetterie: { default: { low: 250, high: 800 } },
            Hotte: { default: { low: 300, high: 1500 } },
            Éclairage: { default: { low: 400, high: 1800 } },
            Poignées: { default: { low: 150, high: 600 } }
        },
        laborRates: {
            demolitionPerSqFt: { low: 4, high: 8 },
            demolitionFixed: { low: 800, high: 2000 },
            cabinetryInstall: { low: 2000, high: 4500 },
            countertopInstall: { low: 600, high: 1400 },
            flooringInstall: { low: 800, high: 2000 },
            plumbingRough: { low: 1000, high: 2500 },
            electricalRough: { low: 800, high: 2000 },
            tileInstall: { low: 500, high: 1400 },
            painting: { low: 400, high: 1200 }
        }
    },
    bathroom: {
        sourceLabel: "Moyennes Grand Montréal 2024-2025 — salle de bain",
        materialAllowances: {
            "Meuble lavabo": { default: { low: 600, high: 2500 } },
            Lavabo: { default: { low: 150, high: 600 } },
            "Comptoir lavabo": { default: { low: 300, high: 1200 } },
            "Tuiles murales": { default: { low: 400, high: 1800 } },
            Plancher: { default: { low: 300, high: 1200 } },
            Miroir: { default: { low: 100, high: 500 } },
            Robinetterie: { default: { low: 150, high: 600 } },
            Douche: { default: { low: 800, high: 3000 } },
            Bain: { default: { low: 400, high: 2000 } },
            Toilette: { default: { low: 200, high: 600 } },
            Éclairage: { default: { low: 150, high: 600 } }
        },
        laborRates: {
            demolitionPerSqFt: { low: 5, high: 10 },
            demolitionFixed: { low: 500, high: 1500 },
            vanityInstall: { low: 400, high: 1000 },
            tileInstall: { low: 1000, high: 3000 },
            flooringInstall: { low: 400, high: 1200 },
            plumbingRough: { low: 1000, high: 2500 },
            electricalRough: { low: 500, high: 1400 },
            showerInstall: { low: 600, high: 1800 },
            painting: { low: 300, high: 800 }
        }
    },
    "powder-room": {
        sourceLabel: "Moyennes Grand Montréal 2024-2025 — salle d'eau",
        materialAllowances: {
            "Meuble lavabo": { default: { low: 400, high: 1500 } },
            Lavabo: { default: { low: 100, high: 400 } },
            Robinetterie: { default: { low: 100, high: 400 } },
            Toilette: { default: { low: 200, high: 600 } },
            Plancher: { default: { low: 200, high: 800 } },
            Miroir: { default: { low: 80, high: 350 } },
            Éclairage: { default: { low: 80, high: 300 } }
        },
        laborRates: {
            demolitionFixed: { low: 300, high: 800 },
            vanityInstall: { low: 250, high: 600 },
            tileInstall: { low: 300, high: 900 },
            plumbingRough: { low: 600, high: 1500 },
            electricalRough: { low: 250, high: 700 },
            painting: { low: 150, high: 500 }
        }
    },
    laundry: {
        sourceLabel: "Moyennes Grand Montréal 2024-2025 — buanderie",
        materialAllowances: {
            Armoires: { default: { low: 1200, high: 4000 } },
            Comptoirs: { default: { low: 300, high: 1200 } },
            Plancher: { default: { low: 300, high: 1000 } },
            Évier: { default: { low: 150, high: 500 } },
            Robinetterie: { default: { low: 100, high: 350 } },
            Rangement: { default: { low: 200, high: 1000 } },
            Éclairage: { default: { low: 100, high: 350 } }
        },
        laborRates: {
            demolitionFixed: { low: 200, high: 700 },
            cabinetryInstall: { low: 400, high: 1200 },
            flooringInstall: { low: 300, high: 900 },
            plumbingRough: { low: 500, high: 1500 },
            electricalRough: { low: 300, high: 900 },
            painting: { low: 200, high: 600 }
        }
    },
    mudroom: {
        sourceLabel: "Moyennes Grand Montréal 2024-2025 — vestibule",
        materialAllowances: {
            Plancher: { default: { low: 500, high: 2000 } },
            Rangement: { default: { low: 400, high: 2000 } },
            "Crochets et patères": { default: { low: 50, high: 300 } },
            Banc: { default: { low: 200, high: 1200 } },
            "Peinture murale": { default: { low: 100, high: 400 } },
            Éclairage: { default: { low: 100, high: 500 } }
        },
        laborRates: {
            demolitionFixed: { low: 200, high: 600 },
            flooringInstall: { low: 400, high: 1200 },
            carpentryInstall: { low: 400, high: 1500 },
            electricalRough: { low: 200, high: 600 },
            painting: { low: 200, high: 600 }
        }
    },
    kitchenette: {
        sourceLabel: "Moyennes Grand Montréal 2024-2025 — cuisinette",
        materialAllowances: {
            Armoires: { default: { low: 2500, high: 6000 } },
            Comptoirs: { default: { low: 800, high: 2200 } },
            Dosserets: { default: { low: 300, high: 1000 } },
            Plancher: { default: { low: 400, high: 1200 } },
            Évier: { default: { low: 150, high: 600 } },
            Robinetterie: { default: { low: 120, high: 450 } },
            Éclairage: { default: { low: 150, high: 600 } }
        },
        laborRates: {
            demolitionFixed: { low: 300, high: 900 },
            cabinetryInstall: { low: 800, high: 2000 },
            countertopInstall: { low: 400, high: 1000 },
            flooringInstall: { low: 300, high: 900 },
            plumbingRough: { low: 600, high: 1500 },
            electricalRough: { low: 400, high: 1200 },
            tileInstall: { low: 250, high: 700 },
            painting: { low: 200, high: 600 }
        }
    },
    bedroom: {
        sourceLabel: "Moyennes Grand Montréal 2024-2025 — chambre",
        materialAllowances: {
            Plancher: { default: { low: 600, high: 2500 } },
            "Peinture murale": { default: { low: 150, high: 600 } },
            "Moulures et plinthes": { default: { low: 150, high: 700 } },
            "Garde-robe": { default: { low: 400, high: 3000 } },
            Éclairage: { default: { low: 100, high: 450 } },
            Fenêtres: { default: { low: 300, high: 1500 } },
            "Store ou rideaux": { default: { low: 80, high: 500 } }
        },
        laborRates: {
            demolitionFixed: { low: 150, high: 600 },
            flooringInstall: { low: 500, high: 1500 },
            painting: { low: 300, high: 900 },
            carpentryInstall: { low: 250, high: 1000 },
            electricalRough: { low: 150, high: 600 },
            windowInstall: { low: 300, high: 1200 }
        }
    },
    "living-room": {
        sourceLabel: "Moyennes Grand Montréal 2024-2025 — salon",
        materialAllowances: {
            Plancher: { default: { low: 1000, high: 4000 } },
            "Peinture murale": { default: { low: 200, high: 900 } },
            "Moulures et plinthes": { default: { low: 200, high: 1000 } },
            Foyer: { default: { low: 600, high: 3500 } },
            "Rangement intégré": { default: { low: 800, high: 3500 } },
            Éclairage: { default: { low: 200, high: 900 } },
            Fenêtres: { default: { low: 500, high: 2500 } },
            "Store ou rideaux": { default: { low: 150, high: 800 } }
        },
        laborRates: {
            demolitionFixed: { low: 250, high: 900 },
            flooringInstall: { low: 800, high: 2500 },
            painting: { low: 400, high: 1200 },
            carpentryInstall: { low: 400, high: 1500 },
            electricalRough: { low: 250, high: 1000 },
            windowInstall: { low: 400, high: 1500 },
            fireplaceInstall: { low: 400, high: 2000 }
        }
    }
});

// ─── Room kind → signature presets ───────────────────────────────────────────

const SIGNATURE_PRESETS_REGISTRY = Object.freeze({
    kitchen: [
        { id: "signature-modern", name: "Signature moderne", description: "Contraste net, lignes sobres, rendu haut de gamme accessible.", selections: { Styles: "Moderne", Palettes: "Graphite et quartz blanc", Armoires: "Ultra-mat", Comptoirs: "Quartz blanc veiné", Dosserets: "Quartz assorti", Poignées: "Noir mat" } },
        { id: "warm-family", name: "Cuisine familiale chaleureuse", description: "Bois blond, lumière chaude, ambiance accueillante.", selections: { Styles: "Transitionnelle", Palettes: "Sable, lin et bois blond", Armoires: "Placage bois", Comptoirs: "Quartz blanc veiné", Dosserets: "Métro blanc" } }
    ],
    bathroom: [
        { id: "spa-luxe", name: "Spa haut de gamme", description: "Palette douce, laiton brossé, rendu hotel-boutique.", selections: { Styles: "Spa luxe", Palettes: "Blanc, crème et laiton brossé", "Tuiles murales": "Grand format marbre", Plancher: "Grand format marbre", Robinetterie: "Laiton brossé" } },
        { id: "clean-premium", name: "Minimalisme premium", description: "Formes nettes, palette claire, lecture architecturale.", selections: { Styles: "Moderne", Palettes: "Blanc pur et chrome", "Tuiles murales": "Grand format blanc", Plancher: "Grand format gris", Robinetterie: "Chrome" } }
    ],
    "powder-room": [
        { id: "elegant-compact", name: "Élégance compacte", description: "Finitions soignées dans un petit espace.", selections: { Styles: "Classique revisité", Palettes: "Blanc et laiton", "Meuble lavabo": "Meuble mural", Robinetterie: "Laiton brossé" } }
    ],
    laundry: [
        { id: "functional-clean", name: "Buanderie fonctionnelle", description: "Organisation optimisée, surfaces durables.", selections: { Styles: "Moderne", Palettes: "Blanc et gris clair", Armoires: "Thermoplastique blanc" } }
    ],
    mudroom: [
        { id: "family-entry", name: "Entrée familiale", description: "Rangement généreux, finitions résistantes.", selections: { Styles: "Transitionnelle", Palettes: "Bois et blanc" } }
    ],
    kitchenette: [
        { id: "compact-modern", name: "Cuisinette moderne", description: "Efficacité maximale dans un espace réduit.", selections: { Styles: "Moderne", Palettes: "Blanc et bois clair", Armoires: "Laqué blanc", Comptoirs: "Quartz blanc" } }
    ],
    bedroom: [
        { id: "serene-retreat", name: "Refuge serein", description: "Palette douce, textures chaleureuses, éclairage tamisé.", selections: { Styles: "Transitionnelle", Palettes: "Blanc cassé, lin et bois", Plancher: "Bois franc chêne blanc", "Peinture murale": "Blanc cassé mat" } },
        { id: "modern-minimal", name: "Chambre minimaliste", description: "Lignes épurées, palette neutre, rangement intégré.", selections: { Styles: "Moderne", Palettes: "Gris doux et blanc", Plancher: "Vinyle rigide gris", "Peinture murale": "Gris perle" } }
    ],
    "living-room": [
        { id: "warm-gathering", name: "Salon chaleureux", description: "Bois, lumière naturelle, confort invitant.", selections: { Styles: "Transitionnelle", Palettes: "Sable, bois et vert sauge", Plancher: "Bois franc chêne naturel", "Peinture murale": "Beige chaud" } },
        { id: "contemporary-open", name: "Salon contemporain", description: "Ouverture, contraste maîtrisé, lecture architecturale.", selections: { Styles: "Moderne", Palettes: "Blanc, gris et noir", Plancher: "Béton ciré ou grand format gris", Foyer: "Foyer linéaire intégré" } }
    ]
});

// ─── Room kind → dominant brief field labels ─────────────────────────────────
// These define which fields drive the whole-room concept generation.

const DOMINANT_BRIEF_FIELDS = Object.freeze({
    kitchen: { palette: "Palette", cabinetry: "Armoires", countertop: "Comptoirs", backsplash: "Dosserets", metalFinish: "Fini métallique", floor: "Plancher" },
    bathroom: { palette: "Palette", vanity: "Meuble lavabo", countertop: "Comptoir lavabo", wallTile: "Tuiles murales", floorTile: "Plancher", metalFinish: "Fini métallique" },
    "powder-room": { palette: "Palette", vanity: "Meuble lavabo", floor: "Plancher", metalFinish: "Fini métallique" },
    laundry: { palette: "Palette", cabinetry: "Armoires", countertop: "Comptoirs", floor: "Plancher" },
    mudroom: { palette: "Palette", floor: "Plancher", storage: "Rangement" },
    kitchenette: { palette: "Palette", cabinetry: "Armoires", countertop: "Comptoirs", backsplash: "Dosserets", metalFinish: "Fini métallique" },
    bedroom: { palette: "Palette", floor: "Plancher", walls: "Peinture murale", closet: "Garde-robe" },
    "living-room": { palette: "Palette", floor: "Plancher", walls: "Peinture murale", fireplace: "Foyer", trim: "Moulures et plinthes" }
});

// ─── Room kind → estimate scenario label ─────────────────────────────────────

const ESTIMATE_SCENARIO_LABELS = Object.freeze({
    kitchen: "kitchen-renovation",
    bathroom: "bathroom-renovation",
    "powder-room": "powder-room-renovation",
    laundry: "laundry-renovation",
    mudroom: "mudroom-renovation",
    kitchenette: "kitchenette-renovation",
    bedroom: "bedroom-renovation",
    "living-room": "living-room-renovation"
});

// ─── Room kind → typical total range (full renovation) ───────────────────────
// Used for quick budget-fit checks before the full estimate runs.

const TYPICAL_TOTAL_RANGES = Object.freeze({
    kitchen: { low: 25000, high: 75000 },
    bathroom: { low: 15000, high: 45000 },
    "powder-room": { low: 5000, high: 18000 },
    laundry: { low: 5000, high: 20000 },
    mudroom: { low: 3000, high: 15000 },
    kitchenette: { low: 10000, high: 35000 },
    bedroom: { low: 3000, high: 18000 },
    "living-room": { low: 5000, high: 30000 }
});

// ─── Public API ──────────────────────────────────────────────────────────────

export function isSupportedProjectRoomKind(roomKind) {
    if (!roomKind || typeof roomKind !== "string") return false;
    // Try exact match first, then normalized match — but reject unknown inputs
    // that would just fall back to "kitchen" through normalizeEstimateRoomKind.
    if (SUPPORTED_SET.has(roomKind)) return true;
    const normalized = normalizeEstimateRoomKind(roomKind, "");
    // normalizeEstimateRoomKind("garage","") returns "kitchen" due to final fallback.
    // That's a false positive. Only accept if the raw input actually resolves
    // to something we explicitly support AND it's not the generic fallback.
    return normalized !== "kitchen"
        ? SUPPORTED_SET.has(normalized)
        : roomKind.toLowerCase().replace(/[^a-z]/g, "").includes("kitchen") || roomKind.toLowerCase().replace(/[^a-z]/g, "").includes("cuisine");
}

export function getBoardCategories(roomKind) {
    const key = normalizeEstimateRoomKind(roomKind);
    return BOARD_CATEGORIES[key] || BOARD_CATEGORIES.kitchen;
}

export function getAccessoryConfigs(roomKind) {
    const key = normalizeEstimateRoomKind(roomKind);
    return ACCESSORY_CONFIGS[key] || ACCESSORY_CONFIGS.kitchen;
}

export function getModificationScope(roomKind) {
    const key = normalizeEstimateRoomKind(roomKind);
    return MODIFICATION_SCOPE[key] || MODIFICATION_SCOPE.kitchen;
}

export function getCostReference(roomKind) {
    const key = normalizeEstimateRoomKind(roomKind);
    return COST_REFERENCES[key] || COST_REFERENCES.kitchen;
}

export function getSignaturePresets(roomKind) {
    const key = normalizeEstimateRoomKind(roomKind);
    return SIGNATURE_PRESETS_REGISTRY[key] || SIGNATURE_PRESETS_REGISTRY.kitchen;
}

export function getDominantBriefFields(roomKind) {
    const key = normalizeEstimateRoomKind(roomKind);
    return DOMINANT_BRIEF_FIELDS[key] || DOMINANT_BRIEF_FIELDS.kitchen;
}

export function getEstimateScenarioLabel(roomKind) {
    const key = normalizeEstimateRoomKind(roomKind);
    return ESTIMATE_SCENARIO_LABELS[key] || "full-room-renovation";
}

export function getTypicalTotalRange(roomKind) {
    const key = normalizeEstimateRoomKind(roomKind);
    return TYPICAL_TOTAL_RANGES[key] || TYPICAL_TOTAL_RANGES.kitchen;
}

export function getRoomPromptFocus(roomKind) {
    const def = getRoomKindDefinition(roomKind);
    return def?.focus || "";
}

export function getRoomRenderLabel(roomKind) {
    const def = getRoomKindDefinition(roomKind);
    return def?.renderLabel || "renovation render";
}
