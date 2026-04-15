const MERCHANT_CATEGORY_LABELS = {
    materials: { fr: "Materiaux et quincaillerie", en: "Materials and hardware" },
    surfaces: { fr: "Ceramique, comptoirs et surfaces", en: "Tile, countertops and surfaces" },
    flooring: { fr: "Planchers", en: "Flooring" },
    paint: { fr: "Peinture", en: "Paint" },
    lighting: { fr: "Eclairage", en: "Lighting" },
    "bath-accessories": { fr: "Salle de bain", en: "Bathroom" },
    "kitchen-accessories": { fr: "Cuisine", en: "Kitchen" },
    decor: { fr: "Decoration", en: "Decor" }
};

const ROOM_CATEGORY_PRIORITY = {
    bathroom: ["materials", "surfaces", "bath-accessories", "lighting", "flooring"],
    kitchen: ["materials", "surfaces", "kitchen-accessories", "lighting", "decor"],
    default: ["materials", "surfaces", "lighting", "decor"]
};

export const QUEBEC_MERCHANT_DIRECTORY = [
    { id: "home-depot-marche-central", label: "Home Depot Marche Central", cityKey: "montreal", postalCode: "H4N 3C5", website: "https://www.homedepot.ca", categories: ["materials"] },
    { id: "rona-montreal", label: "RONA Montreal", cityKey: "montreal", postalCode: "H1S 1A7", website: "https://www.rona.ca", categories: ["materials"] },
    { id: "reno-depot-montreal", label: "Reno-Depot Montreal", cityKey: "montreal", postalCode: "H1S 1A7", website: "https://www.renodepot.com", categories: ["materials"] },
    { id: "bmr-montreal", label: "BMR Montreal", cityKey: "montreal", postalCode: "H1Z 4A3", website: "https://www.bmr.ca", categories: ["materials"] },
    { id: "materiaux-miron", label: "Materiaux Miron", cityKey: "montreal", postalCode: "H1Z 4A3", website: "https://www.materiauxmiron.com", categories: ["materials"] },
    { id: "l-villeneuve", label: "L. Villeneuve & Cie", cityKey: "montreal", postalCode: "H1X 2S6", website: "https://www.lvilleneuve.com", categories: ["materials"] },
    { id: "pont-masson-montreal-est", label: "Pont-Masson Montreal-Est", cityKey: "montreal", postalCode: "H1B 5K4", website: "https://www.pontmasson.com", categories: ["materials"] },
    { id: "ciot-montreal", label: "Ciot Montreal", cityKey: "montreal", postalCode: "H4S 1W6", website: "https://www.ciot.com", categories: ["surfaces"] },
    { id: "ceragres-montreal", label: "Ceragres Montreal", cityKey: "montreal", postalCode: "H2S 3L5", website: "https://www.ceragres.ca", categories: ["surfaces"] },
    { id: "italbec", label: "Italbec", cityKey: "montreal", postalCode: "H2P 2G7", website: "https://www.italbec.com", categories: ["surfaces"] },
    { id: "ceramique-royal", label: "Ceramique Royal", cityKey: "montreal", postalCode: "H1P 1Y3", website: "https://www.ceramiqueroyal.com", categories: ["surfaces"] },
    { id: "flordeco-montreal", label: "Flordeco Montreal", cityKey: "montreal", postalCode: "H1P 3E4", website: "https://www.flordeco.ca", categories: ["flooring"] },
    { id: "benjamin-moore-montreal", label: "Benjamin Moore Montreal", cityKey: "montreal", postalCode: "H2S 1T8", website: "https://www.benjaminmoore.com", categories: ["paint"] },
    { id: "luminaire-authentik", label: "Luminaire Authentik", cityKey: "montreal", postalCode: "H2T 1S1", website: "https://www.luminaireauthentik.com", categories: ["lighting"] },
    { id: "bain-depot-montreal", label: "Bain Depot Montreal", cityKey: "montreal", postalCode: "H1P 3E4", website: "https://www.baindepot.com", categories: ["bath-accessories"] },
    { id: "agua-canada-montreal", label: "Agua Canada", cityKey: "montreal", postalCode: "H1P 3E4", website: "https://www.aguacanada.com", categories: ["bath-accessories"] },
    { id: "ricardo-boutique-montreal", label: "Ricardo Boutique", cityKey: "montreal", postalCode: "H2X 1X4", website: "https://boutique.ricardocuisine.com", categories: ["kitchen-accessories"] },
    { id: "structube-montreal", label: "Structube Montreal", cityKey: "montreal", postalCode: "H1N 3Y8", website: "https://www.structube.com", categories: ["decor"] },
    { id: "bouclair-montreal", label: "Bouclair Montreal", cityKey: "montreal", postalCode: "H4P 2N2", website: "https://www.bouclair.com", categories: ["decor"] },
    { id: "maison-corbeil-montreal", label: "Maison Corbeil", cityKey: "montreal", postalCode: "H4P 2N2", website: "https://www.maisoncorbeil.com", categories: ["decor"] },
    { id: "zone-maison-montreal", label: "Zone Maison", cityKey: "montreal", postalCode: "H2T 1S1", website: "https://www.zonemaison.com", categories: ["decor"] },
    { id: "eq3-montreal", label: "EQ3 Montreal", cityKey: "montreal", postalCode: "H3Z 2Y7", website: "https://www.eq3.com", categories: ["decor"] },
    { id: "homesense-montreal", label: "HomeSense Montreal", cityKey: "montreal", postalCode: "H4N 3H5", website: "https://www.homesense.ca", categories: ["decor"] },

    { id: "home-depot-laval", label: "Home Depot Laval", cityKey: "laval", postalCode: "H7T 2H6", website: "https://www.homedepot.ca", categories: ["materials"] },
    { id: "rona-laval", label: "RONA Laval", cityKey: "laval", postalCode: "H7L 3W3", website: "https://www.rona.ca", categories: ["materials"] },
    { id: "patrick-morin-laval", label: "Patrick Morin Laval", cityKey: "laval", postalCode: "H7P 5P2", website: "https://www.patrickmorin.com", categories: ["materials"] },
    { id: "bmr-laval", label: "BMR Laval", cityKey: "laval", postalCode: "H7M 5E2", website: "https://www.bmr.ca", categories: ["materials"] },
    { id: "ciot-laval", label: "Ciot Laval", cityKey: "laval", postalCode: "H7L 5X9", website: "https://www.ciot.com", categories: ["surfaces"] },
    { id: "ceragres-laval", label: "Ceragres Laval", cityKey: "laval", postalCode: "H7T 1C8", website: "https://www.ceragres.ca", categories: ["surfaces"] },
    { id: "structube-laval", label: "Structube Laval", cityKey: "laval", postalCode: "H7T 1C8", website: "https://www.structube.com", categories: ["decor"] },
    { id: "bouclair-laval", label: "Bouclair Laval", cityKey: "laval", postalCode: "H7T 1C8", website: "https://www.bouclair.com", categories: ["decor"] },

    { id: "canac-quebec", label: "Canac Quebec", cityKey: "quebec", postalCode: "G1M 3M7", website: "https://www.canac.ca", categories: ["materials"] },
    { id: "home-depot-quebec", label: "Home Depot Quebec", cityKey: "quebec", postalCode: "G1M 3S4", website: "https://www.homedepot.ca", categories: ["materials"] },
    { id: "rona-quebec", label: "RONA Quebec", cityKey: "quebec", postalCode: "G1P 4P3", website: "https://www.rona.ca", categories: ["materials"] },
    { id: "materiaux-audet", label: "Materiaux Audet", cityKey: "quebec", postalCode: "G1P 4S6", website: "https://www.materiauxaudet.com", categories: ["materials"] },
    { id: "ceramique-decor-quebec", label: "Ceramique Decor", cityKey: "quebec", postalCode: "G1P 4S6", website: "https://www.ceramiquedecor.com", categories: ["surfaces"] },
    { id: "ciot-quebec", label: "Ciot Quebec", cityKey: "quebec", postalCode: "G1P 4S6", website: "https://www.ciot.com", categories: ["surfaces"] },
    { id: "ceragres-quebec", label: "Ceragres Quebec", cityKey: "quebec", postalCode: "G1M 3S4", website: "https://www.ceragres.ca", categories: ["surfaces"] },
    { id: "structube-quebec", label: "Structube Quebec", cityKey: "quebec", postalCode: "G1V 4M6", website: "https://www.structube.com", categories: ["decor"] },
    { id: "bouclair-quebec", label: "Bouclair Quebec", cityKey: "quebec", postalCode: "G1V 4M6", website: "https://www.bouclair.com", categories: ["decor"] },
    { id: "zone-maison-quebec", label: "Zone Maison Quebec", cityKey: "quebec", postalCode: "G1R 2C1", website: "https://www.zonemaison.com", categories: ["decor"] },

    { id: "home-depot-gatineau", label: "Home Depot Gatineau", cityKey: "gatineau", postalCode: "J8T 8A3", website: "https://www.homedepot.ca", categories: ["materials"] },
    { id: "rona-gatineau", label: "RONA Gatineau", cityKey: "gatineau", postalCode: "J8T 8A3", website: "https://www.rona.ca", categories: ["materials"] },
    { id: "bmr-gatineau", label: "BMR Gatineau", cityKey: "gatineau", postalCode: "J8P 7C7", website: "https://www.bmr.ca", categories: ["materials"] },
    { id: "structube-gatineau", label: "Structube Gatineau", cityKey: "gatineau", postalCode: "J8T 8A3", website: "https://www.structube.com", categories: ["decor"] },
    { id: "bouclair-gatineau", label: "Bouclair Gatineau", cityKey: "gatineau", postalCode: "J8T 8A3", website: "https://www.bouclair.com", categories: ["decor"] },

    { id: "home-depot-sherbrooke", label: "Home Depot Sherbrooke", cityKey: "sherbrooke", postalCode: "J1L 2B5", website: "https://www.homedepot.ca", categories: ["materials"] },
    { id: "rona-sherbrooke", label: "RONA Sherbrooke", cityKey: "sherbrooke", postalCode: "J1G 1A2", website: "https://www.rona.ca", categories: ["materials"] },
    { id: "canac-sherbrooke", label: "Canac Sherbrooke", cityKey: "sherbrooke", postalCode: "J1L 2B5", website: "https://www.canac.ca", categories: ["materials"] },
    { id: "ceragres-sherbrooke", label: "Ceragres Sherbrooke", cityKey: "sherbrooke", postalCode: "J1L 2B5", website: "https://www.ceragres.ca", categories: ["surfaces"] },
    { id: "structube-sherbrooke", label: "Structube Sherbrooke", cityKey: "sherbrooke", postalCode: "J1L 2B5", website: "https://www.structube.com", categories: ["decor"] },
    { id: "bouclair-sherbrooke", label: "Bouclair Sherbrooke", cityKey: "sherbrooke", postalCode: "J1L 2B5", website: "https://www.bouclair.com", categories: ["decor"] },

    { id: "home-depot-trois-rivieres", label: "Home Depot Trois-Rivieres", cityKey: "trois-rivieres", postalCode: "G8T 9P1", website: "https://www.homedepot.ca", categories: ["materials"] },
    { id: "rona-trois-rivieres", label: "RONA Trois-Rivieres", cityKey: "trois-rivieres", postalCode: "G8T 7A6", website: "https://www.rona.ca", categories: ["materials"] },
    { id: "canac-trois-rivieres", label: "Canac Trois-Rivieres", cityKey: "trois-rivieres", postalCode: "G8T 7A6", website: "https://www.canac.ca", categories: ["materials"] },
    { id: "entrepot-reno-tr", label: "Entrepot de la Reno", cityKey: "trois-rivieres", postalCode: "G8T 7A6", website: "https://www.renodepot.com", categories: ["materials"] },

    { id: "home-depot-saguenay", label: "Home Depot Chicoutimi", cityKey: "saguenay", postalCode: "G7H 5B1", website: "https://www.homedepot.ca", categories: ["materials"] },
    { id: "rona-saguenay", label: "RONA Chicoutimi", cityKey: "saguenay", postalCode: "G7H 5B1", website: "https://www.rona.ca", categories: ["materials"] },
    { id: "canac-saguenay", label: "Canac Chicoutimi", cityKey: "saguenay", postalCode: "G7H 5B1", website: "https://www.canac.ca", categories: ["materials"] },

    { id: "canac-levis", label: "Canac Levis", cityKey: "levis", postalCode: "G6V 9J4", website: "https://www.canac.ca", categories: ["materials"] },
    { id: "rona-levis", label: "RONA Levis", cityKey: "levis", postalCode: "G6V 7M5", website: "https://www.rona.ca", categories: ["materials"] },
    { id: "home-depot-levis", label: "Home Depot Levis", cityKey: "levis", postalCode: "G6V 9J4", website: "https://www.homedepot.ca", categories: ["materials"] },
    { id: "structube-levis", label: "Structube Levis", cityKey: "levis", postalCode: "G6V 9J4", website: "https://www.structube.com", categories: ["decor"] },
    { id: "bouclair-levis", label: "Bouclair Levis", cityKey: "levis", postalCode: "G6V 9J4", website: "https://www.bouclair.com", categories: ["decor"] },

    { id: "canac-drummondville", label: "Canac Drummondville", cityKey: "drummondville", postalCode: "J2C 6X9", website: "https://www.canac.ca", categories: ["materials"] },
    { id: "rona-drummondville", label: "RONA Drummondville", cityKey: "drummondville", postalCode: "J2C 6X9", website: "https://www.rona.ca", categories: ["materials"] },
    { id: "home-hardware-drummondville", label: "Home Hardware Drummondville", cityKey: "drummondville", postalCode: "J2C 1E1", website: "https://www.homehardware.ca", categories: ["materials"] },
    { id: "flordeco-drummondville", label: "Flordeco Drummondville", cityKey: "drummondville", postalCode: "J2C 2B6", website: "https://www.flordeco.ca", categories: ["flooring"] },

    { id: "canac-rimouski", label: "Canac Rimouski", cityKey: "rimouski", postalCode: "G5L 7R5", website: "https://www.canac.ca", categories: ["materials"] },
    { id: "rona-rimouski", label: "RONA Rimouski", cityKey: "rimouski", postalCode: "G5L 7R5", website: "https://www.rona.ca", categories: ["materials"] },
    { id: "materiaux-rioux", label: "Materiaux Rioux", cityKey: "rimouski", postalCode: "G5L 7R5", website: "https://www.rona.ca", categories: ["materials"] },

    { id: "canac-alma", label: "Canac Alma", cityKey: "saguenay", postalCode: "G8B 5W1", website: "https://www.canac.ca", categories: ["materials"] },
    { id: "rona-alma", label: "RONA Alma", cityKey: "saguenay", postalCode: "G8B 5W1", website: "https://www.rona.ca", categories: ["materials"] },

    { id: "rona-rouyn", label: "RONA Rouyn", cityKey: null, postalCode: "J9X 5B7", website: "https://www.rona.ca", categories: ["materials"] },
    { id: "home-hardware-rouyn", label: "Home Hardware Rouyn", cityKey: null, postalCode: "J9X 5B7", website: "https://www.homehardware.ca", categories: ["materials"] },
    { id: "rona-val-dor", label: "RONA Val-d'Or", cityKey: null, postalCode: "J9P 1Y3", website: "https://www.rona.ca", categories: ["materials"] },
    { id: "home-hardware-val-dor", label: "Home Hardware Val-d'Or", cityKey: null, postalCode: "J9P 1Y3", website: "https://www.homehardware.ca", categories: ["materials"] },

    { id: "bain-depot-provincial", label: "Bain Depot", cityKey: null, postalCode: "", website: "https://www.baindepot.com", categories: ["bath-accessories"] },
    { id: "agua-canada-provincial", label: "Agua Canada", cityKey: null, postalCode: "", website: "https://www.aguacanada.com", categories: ["bath-accessories"] },
    { id: "aquabrass-provincial", label: "Aquabrass", cityKey: null, postalCode: "", website: "https://www.aquabrass.com", categories: ["bath-accessories"] },
    { id: "riobel-provincial", label: "Riobel", cityKey: null, postalCode: "", website: "https://www.riobel.ca", categories: ["bath-accessories"] },
    { id: "wolseley-provincial", label: "Wolseley", cityKey: null, postalCode: "", website: "https://www.wolseleyexpress.com", categories: ["bath-accessories", "materials"] },
    { id: "ricardo-boutique-provincial", label: "Ricardo Boutique", cityKey: null, postalCode: "", website: "https://boutique.ricardocuisine.com", categories: ["kitchen-accessories"] },
    { id: "linen-chest-provincial", label: "Linen Chest", cityKey: null, postalCode: "", website: "https://www.linenchest.com", categories: ["kitchen-accessories", "decor"] },
    { id: "stokes-provincial", label: "Stokes", cityKey: null, postalCode: "", website: "https://www.stokesstores.com", categories: ["kitchen-accessories"] },
    { id: "williams-sonoma-provincial", label: "Williams Sonoma", cityKey: null, postalCode: "", website: "https://www.williams-sonoma.ca", categories: ["kitchen-accessories"] },
    { id: "structube-provincial", label: "Structube", cityKey: null, postalCode: "", website: "https://www.structube.com", categories: ["decor"] },
    { id: "bouclair-provincial", label: "Bouclair", cityKey: null, postalCode: "", website: "https://www.bouclair.com", categories: ["decor"] },
    { id: "maison-corbeil-provincial", label: "Maison Corbeil", cityKey: null, postalCode: "", website: "https://www.maisoncorbeil.com", categories: ["decor"] },
    { id: "zone-maison-provincial", label: "Zone Maison", cityKey: null, postalCode: "", website: "https://www.zonemaison.com", categories: ["decor"] },
    { id: "eq3-provincial", label: "EQ3", cityKey: null, postalCode: "", website: "https://www.eq3.com", categories: ["decor"] },
    { id: "homesense-provincial", label: "HomeSense", cityKey: null, postalCode: "", website: "https://www.homesense.ca", categories: ["decor"] },
    { id: "urban-barn-provincial", label: "Urban Barn", cityKey: null, postalCode: "", website: "https://www.urbanbarn.com", categories: ["decor"] },
    { id: "ikea-provincial", label: "IKEA", cityKey: null, postalCode: "", website: "https://www.ikea.com/ca/fr", categories: ["decor", "kitchen-accessories"] }
];

export function getMerchantCategoryLabel(categoryKey, language = "fr") {
    const entry = MERCHANT_CATEGORY_LABELS[categoryKey] || MERCHANT_CATEGORY_LABELS.materials;
    return language === "en" ? entry.en : entry.fr;
}

export function getMerchantCategoryPriority(roomKind = "default") {
    return ROOM_CATEGORY_PRIORITY[roomKind] || ROOM_CATEGORY_PRIORITY.default;
}