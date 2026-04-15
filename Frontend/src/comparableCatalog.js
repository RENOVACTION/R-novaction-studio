import { getKitchenTileComparableEntries } from "./kitchenTileComparableCatalog.js";
import { getComparableProductImageBankEntries } from "./productImageBank.js";
import { getRecommendedMerchantBankEntries } from "./recommendedMerchantImageBank.js";

function normalizeForMatching(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
}

const SUPPLIER_ID_BY_NAME = {
    "home depot": "homeDepot",
    rona: "rona",
    canac: "canac",
    "patrick morin": "patrickMorin",
    ikea: "ikea",
    "bain depot": "bainDepot"
};

function inferSupplierIdFromName(supplierName = "") {
    const normalizedSupplierName = normalizeForMatching(supplierName);

    return Object.entries(SUPPLIER_ID_BY_NAME).find(([candidate]) => normalizedSupplierName.includes(candidate))?.[1] || "";
}

function createComparableProductReference({
    category = "",
    title = "",
    summary = "",
    material = "",
    dominantColor = "",
    finish = "",
    style = "",
    pattern = "",
    shape = "",
    mountingStyle = "",
    keyAttributes = [],
    searchKeywords = [],
    secondaryColors = []
} = {}) {
    const dedupe = (values = [], limit = 12) => Array.from(new Set((Array.isArray(values) ? values : [values])
        .map((value) => String(value || "").trim())
        .filter(Boolean))).slice(0, limit);

    return {
        category,
        productTitle: title,
        summary: summary || title,
        material,
        dominantColor,
        finish,
        style,
        pattern,
        shape,
        mountingStyle,
        appearanceSignature: [dominantColor, finish, style, pattern, shape, mountingStyle].filter(Boolean).join(" • "),
        keyAttributes: dedupe(keyAttributes),
        searchKeywords: dedupe(searchKeywords, 16),
        secondaryColors: dedupe(secondaryColors, 4)
    };
}

function createSupplierEntry(title, supplierName, href, price, note = "", metadata = {}) {
    const supplierId = String(metadata?.supplierId || inferSupplierIdFromName(supplierName)).trim();

    return {
        title,
        supplierName,
        href,
        price,
        note,
        ...metadata,
        ...(supplierId ? { supplierId } : {})
    };
}

function createCountertopSupplierEntry(title, supplierName, href, price, widthInches, depthInches, note = "", metadata = {}) {
    const supplierId = String(metadata?.supplierId || inferSupplierIdFromName(supplierName)).trim();

    return {
        title,
        supplierName,
        href,
        price,
        widthInches,
        depthInches,
        note,
        ...metadata,
        ...(supplierId ? { supplierId } : {})
    };
}

function getComparableSupplierBucketKey(entry = {}) {
    const supplierId = String(entry?.supplierId || inferSupplierIdFromName(entry?.supplierName)).trim();

    if (supplierId) {
        return supplierId;
    }

    const normalizedSupplierName = normalizeForMatching(entry?.supplierName);
    return normalizedSupplierName || String(entry?.href || "").trim();
}

function balanceComparableEntries(entries = [], maxTotal = 18) {
    const supplierBuckets = [];
    const bucketByKey = new Map();

    (Array.isArray(entries) ? entries : []).forEach((entry) => {
        const supplierKey = getComparableSupplierBucketKey(entry);

        if (!bucketByKey.has(supplierKey)) {
            const nextBucket = [];
            bucketByKey.set(supplierKey, nextBucket);
            supplierBuckets.push(nextBucket);
        }

        bucketByKey.get(supplierKey).push(entry);
    });

    const balancedEntries = [];
    let roundIndex = 0;

    while (balancedEntries.length < maxTotal) {
        let addedEntry = false;

        supplierBuckets.forEach((bucket) => {
            if (balancedEntries.length >= maxTotal) {
                return;
            }

            if (bucket.length <= roundIndex) {
                return;
            }

            balancedEntries.push(bucket[roundIndex]);
            addedEntry = true;
        });

        if (!addedEntry) {
            break;
        }

        roundIndex += 1;
    }

    return balancedEntries;
}

function mergeComparableEntries(curatedEntries = [], bankEntries = []) {
    return balanceComparableEntries([...(Array.isArray(curatedEntries) ? curatedEntries : []), ...(Array.isArray(bankEntries) ? bankEntries : [])]
        .filter((entry, index, entries) => {
            const href = String(entry?.href || "").trim();

            if (!href) {
                return false;
            }

            return entries.findIndex((candidate) => String(candidate?.href || "").trim() === href) === index;
        }));
}

const BATHROOM_COMPARABLES = {
    Toilettes: {
        murale: [
            createSupplierEntry(
                "DeerValley Liberty 4/6L Dual Flush Standard Height Elongated Toilet DV-1F0069-CF",
                "Home Depot Canada",
                "https://www.homedepot.ca/product/deervalley-liberty-4-6l-dual-flush-standard-height-elongated-toilet-dv-1f0069-cf/1001933060",
                639,
                "Repère relevé en ligne en mars 2026"
            ),
            createSupplierEntry(
                "DeerValley Liberty 4/6L Dual Flush Right Height Elongated Toilet DV-1F0070-CF",
                "Home Depot Canada",
                "https://www.homedepot.ca/product/deervalley-liberty-4-6l-dual-flush-right-height-elongated-toilet-dv-1f0070-cf/1001933065",
                635,
                "Repère relevé en ligne en mars 2026"
            ),
            createSupplierEntry(
                "DeerValley Liberty 4/6L Dual Flush Right Height Elongated Toilet DV-1F0070",
                "Home Depot Canada",
                "https://www.homedepot.ca/product/deervalley-liberty-4-6l-dual-flush-right-height-elongated-toilet-dv-1f0070/1001933062",
                305,
                "Repère relevé en ligne en mars 2026"
            ),
            createSupplierEntry(
                "DeerValley Liberty 4/6L Dual Flush Standard Height Elongated Toilet DV-1F0069B-CF",
                "Home Depot Canada",
                "https://www.homedepot.ca/product/deervalley-liberty-4-6l-dual-flush-standard-height-elongated-toilet-dv-1f0069b-cf/1001933067",
                698,
                "Repère relevé en ligne en mars 2026"
            )
        ],
        standard: [
            createSupplierEntry(
                "DeerValley Liberty 4/6L Dual Flush Right Height Elongated Toilet DV-1F0070",
                "Home Depot Canada",
                "https://www.homedepot.ca/product/deervalley-liberty-4-6l-dual-flush-right-height-elongated-toilet-dv-1f0070/1001933062",
                305,
                "Repère relevé en ligne en mars 2026"
            ),
            createSupplierEntry(
                "Toilette monopièce à chasse double et cuve allongée LUDO",
                "Bain Dépôt",
                "https://www.baindepot.com/toilette-monopiece-chasse-double-et-cuve-allongee-ludo-t0151.html?pid=26074",
                199,
                "Prix observé sur Bain Dépôt en mars 2026"
            ),
            createSupplierEntry(
                "Toilette monopièce à évacuation double et raccordement de 10 po HUDSON",
                "Bain Dépôt",
                "https://www.baindepot.com/toilette-monopiece-a-cuve-allongee-evacuation-double-et-raccordement-de-10po-hudson-t-0397df-10.html",
                399,
                "Prix observé sur Bain Dépôt en mars 2026"
            )
        ]
    },
    "Meuble lavabo": {
        simple: [
            createSupplierEntry(
                "ENHET / TVALLEN Meuble pour lavabo/lavabo/mitigeur, blanc, 65x49x66 cm",
                "IKEA Canada",
                "https://www.ikea.com/ca/fr/p/enhet-tvaellen-meuble-pour-lavabo-lavabo-mitigeur-blanc-s69557831/",
                299,
                "Prix observé sur fiche produit IKEA en mars 2026"
            ),
            createSupplierEntry(
                "HAVBACK / ORRSJON Meuble a tiroirs/lavabo/mitigeur, blanc, 63.6x55.3x70.3 cm",
                "IKEA Canada",
                "https://www.ikea.com/ca/fr/p/havbaeck-orrsjoen-meuble-a-tiroirs-lavabo-mitigeur-blanc-s69590091/",
                379,
                "Prix observé sur fiche produit IKEA en mars 2026"
            ),
            createSupplierEntry(
                "HAVBACK Meuble-lavabo a tiroirs, gris fonce, 91x53x64 cm",
                "IKEA Canada",
                "https://www.ikea.com/ca/fr/p/havbaeck-meuble-lavabo-a-tiroirs-gris-fonce-10535228/",
                260,
                "Repère relevé en ligne en mars 2026"
            ),
            createSupplierEntry(
                "Vanité murale 30 po fini noir mat - Collection Raven",
                "Bain Dépôt",
                "https://www.baindepot.com/ensemble-meuble-lavabo-collection-raven.html?pid=27433",
                349,
                "Prix observé sur Bain Dépôt en mars 2026"
            )
        ],
        double: [
            createSupplierEntry(
                "ANGSJON / BACKSJON Meuble a tiroirs/lavabo/mitigeur, effet chene/blanc marbre, 79x55x72 cm",
                "IKEA Canada",
                "https://www.ikea.com/ca/fr/p/aengsjoen-backsjoen-meuble-a-tiroirs-lavabo-mitigeur-eff-chene-blanc-marbre-s69534024/",
                659,
                "Repère relevé en ligne en mars 2026"
            ),
            createSupplierEntry(
                "HEMNES / ORRSJON Meuble a tiroirs/lavabo/mitigeur, blanc, 79x55x89 cm",
                "IKEA Canada",
                "https://www.ikea.com/ca/fr/p/hemnes-orrsjoen-meuble-a-tiroirs-lavabo-mitigeur-blanc-s59578612/",
                519,
                "Prix promo observé en mars 2026"
            ),
            createSupplierEntry(
                "HAVBACK / ORRSJON Meuble lavabo/vasque/mitigeur, gris fonce/effet chene blanc marbre, 155x55x72 cm",
                "IKEA Canada",
                "https://www.ikea.com/ca/fr/p/havbaeck-orrsjoen-meuble-lavabo-vasque-mitigeur-gris-fonce-effet-chene-blanc-marbre-s39535794/",
                899,
                "Repère relevé en ligne en mars 2026"
            ),
            createSupplierEntry(
                "Vanité murale 60 po effet bois pâle 4 portes - Collection Arden",
                "Bain Dépôt",
                "https://www.baindepot.com/meuble-lavabo-collection-arden.html?pid=26452",
                339,
                "Prix observé sur Bain Dépôt en mars 2026"
            )
        ]
    },
    Lavabo: {
        default: [
            createSupplierEntry(
                "Dessus de vanité 30 po en polymarbre blanc à lavabo rectangulaire pour vanité 30 po x 16 po",
                "Bain Dépôt",
                "https://www.baindepot.com/dessus-de-vanite-en-polymarbre-blanc-30po-vt-sq19-754.html",
                90,
                "Prix observé sur Bain Dépôt en mars 2026"
            ),
            createSupplierEntry(
                "Lavabo sur piédestal en polymarbre blanc mat",
                "Bain Dépôt",
                "https://www.baindepot.com/lavabo-sur-piedestal-en-polymarbre-blanc-ps1632ro-wh.html",
                599,
                "Prix observé sur Bain Dépôt en mars 2026"
            ),
            createSupplierEntry(
                "Dessus de vanité 49 po en quartz blanc avec lavabo rectangulaire pour vanité 48 po x 21 po",
                "Bain Dépôt",
                "https://www.baindepot.com/dessus-de-vanite-48po-en-quartz-blanc-creme-pour-robinet-monotrou-incluant-un-backsplash-vt-sq44-4922.html",
                610,
                "Prix observé sur Bain Dépôt en mars 2026"
            )
        ]
    },
    Douche: {
        walkIn: [
            createSupplierEntry(
                "Douche à panneaux fixes 36 po",
                "Bain Dépôt",
                "https://www.baindepot.com/douche-walk-in-avec-panneau-fixe-allegra-36-sd.html?pid=7446",
                429,
                "Prix observé sur Bain Dépôt en mars 2026"
            ),
            createSupplierEntry(
                "Douche à panneau fixe 48 po ELISEO",
                "Bain Dépôt",
                "https://www.baindepot.com/douche-a-panneaux-fixes-48-dw-48fbk.html",
                659,
                "Prix observé sur Bain Dépôt en mars 2026"
            ),
            createSupplierEntry(
                "Douche à panneaux de façade fixes 36 po, panneau latéral 36 po et panneau pivotant 12 po",
                "Bain Dépôt",
                "https://www.baindepot.com/douche-walk-in-avec-facade-panneau-lateral-et-panneau-pivotant-allegra-363612-sd.html?pid=7517",
                1087,
                "Prix observé sur Bain Dépôt en mars 2026"
            ),
            createSupplierEntry(
                "Porte de douche coulissante encadrée Cormor 36 x 74 po quincaillerie noir mat",
                "RONA",
                "https://www.rona.ca/fr/produit/porte-de-douche-coulissante-encadree-cormor-de-streamline-36-x-74-po-quincaillerie-noir-mat-et-verre-transparent-332086903",
                0,
                "Fiche produit relevée sur RONA en avril 2026",
                {
                    supplierId: "rona",
                    imageUrl: "https://cdn.rona.ca/webassets/images/332086903_FrontFacingImage_frCA_l.jpg",
                    productReference: createComparableProductReference({
                        category: "Douche",
                        title: "Porte de douche coulissante encadrée Cormor 36 x 74 po quincaillerie noir mat",
                        summary: "Porte de douche verre clair avec quincaillerie noir mat et profil contemporain.",
                        material: "verre",
                        dominantColor: "noir",
                        finish: "mat",
                        style: "contemporain",
                        shape: "rectangulaire",
                        mountingStyle: "coulissante",
                        keyAttributes: ["verre transparent", "quincaillerie noire", "walk-in"],
                        searchKeywords: ["porte douche noire", "verre clair", "coulissante"]
                    })
                }
            ),
            createSupplierEntry(
                "Porte de douche coulissante Alaska finition ronde noire 48 po",
                "Canac",
                "https://www.canac.ca/canac/fr/2/p/porte-de-douche-coulissante-alaska-finition-ronde-noire-48-po/KD3267",
                0,
                "Fiche produit relevée sur Canac en avril 2026",
                {
                    supplierId: "canac",
                    imageUrl: "https://res.cloudinary.com/canac-prod/image/upload/f_auto,q_auto/KD3267_1",
                    productReference: createComparableProductReference({
                        category: "Douche",
                        title: "Porte de douche coulissante Alaska finition ronde noire 48 po",
                        summary: "Porte de douche coulissante noire avec vitrage clair et ligne arrondie.",
                        material: "verre",
                        dominantColor: "noir",
                        finish: "mat",
                        style: "contemporain",
                        shape: "rectangulaire",
                        mountingStyle: "coulissante",
                        keyAttributes: ["48 po", "verre clair", "profil noir"],
                        searchKeywords: ["porte douche noire", "coulissante", "48 po"]
                    })
                }
            )
        ],
        alcove: [
            createSupplierEntry(
                "Ensemble de douche en alcôve 32 po x 60 po noir avec porte, murs, base et tablette",
                "Bain Dépôt",
                "https://www.baindepot.com/ensemble-de-douche-sk-linus.html?pid=19472",
                999,
                "Prix observé sur Bain Dépôt en mars 2026"
            ),
            createSupplierEntry(
                "Ensemble de douche ronde 36 po x 36 po avec porte noir mat, base, murs effet marbre et tablettes de verre",
                "Bain Dépôt",
                "https://www.baindepot.com/ensemble-de-douche-sk-thallo.html?pid=9100",
                799,
                "Prix observé sur Bain Dépôt en mars 2026"
            ),
            createSupplierEntry(
                "Porte de douche coulissante 60 po nickel brossé - SERRA",
                "Bain Dépôt",
                "https://www.baindepot.com/porte-de-douche-coulissante-dsl5560-sd.html?pid=26920",
                489,
                "Prix observé sur Bain Dépôt en mars 2026"
            ),
            createSupplierEntry(
                "Porte de douche à pivot Lyla avec panneau latéral noir mat 42 x 79 po",
                "RONA",
                "https://www.rona.ca/fr/produit/porte-de-douche-a-pivot-gef-lyla-avec-panneau-lateral-noir-mat-42-x-79-po-avec-panneau-de-34-po-ldp42mbsd34sp-332104395",
                0,
                "Fiche produit relevée sur RONA en avril 2026",
                {
                    supplierId: "rona",
                    imageUrl: "https://cdn.rona.ca/webassets/images/332104395_FrontFacingImage_frCA_l.jpg",
                    productReference: createComparableProductReference({
                        category: "Douche",
                        title: "Porte de douche à pivot Lyla avec panneau latéral noir mat 42 x 79 po",
                        summary: "Ensemble douche alcôve/pivot avec verre clair et cadre noir mat.",
                        material: "verre",
                        dominantColor: "noir",
                        finish: "mat",
                        style: "contemporain",
                        shape: "rectangulaire",
                        mountingStyle: "pivotante",
                        keyAttributes: ["alcôve", "panneau latéral", "verre clair"],
                        searchKeywords: ["porte bain-douche", "pivotante", "noir mat"]
                    })
                }
            ),
            createSupplierEntry(
                "Porte de baignoire-douche Alaska finition carrée noire 60 po",
                "Canac",
                "https://www.canac.ca/canac/fr/2/p/porte-de-baignoire-douche-alaska-finition-carree-noire-60-po/KD3276",
                0,
                "Fiche produit relevée sur Canac en avril 2026",
                {
                    supplierId: "canac",
                    imageUrl: "https://res.cloudinary.com/canac-prod/image/upload/f_auto,q_auto/KD3276_1",
                    productReference: createComparableProductReference({
                        category: "Douche",
                        title: "Porte de baignoire-douche Alaska finition carrée noire 60 po",
                        summary: "Porte bain-douche carrée noire pour alcôve avec vitrage clair.",
                        material: "verre",
                        dominantColor: "noir",
                        finish: "mat",
                        style: "contemporain",
                        shape: "rectangulaire",
                        mountingStyle: "coulissante",
                        keyAttributes: ["bain-douche", "alcôve", "60 po"],
                        searchKeywords: ["porte bain-douche", "alcôve", "noir mat"]
                    })
                }
            )
        ]
    },
    Robinetterie: {
        noir: [
            createSupplierEntry(
                "Pfister Ferris Single Handle Bathroom Faucet in Black",
                "Home Depot Canada",
                "https://www.homedepot.ca/product/pfister-ferris-single-handle-4-inch-centerset-single-hole-bathroom-faucet-vanity-tap-in-black-drain-deckplate-incl-/1001564744",
                134,
                "Repère relevé sur la page de recherche Home Depot en mars 2026"
            ),
            createSupplierEntry(
                "KOHLER Ashan 1-Handle Bathroom Sink Faucet in Black",
                "Home Depot Canada",
                "https://www.homedepot.ca/product/kohler-ashan-1-handle-bathroom-sink-faucet-in-black/1001757187",
                178,
                "Repère relevé sur la page de recherche Home Depot en mars 2026"
            ),
            createSupplierEntry(
                "Robinet de lavabo monotrou fini noir mat avec bonde",
                "Bain Dépôt",
                "https://www.baindepot.com/robinet-de-lavabo-monotrou-avec-bonde-f-4021-3.html?pid=17750",
                89,
                "Prix observé sur Bain Dépôt en mars 2026"
            ),
            createSupplierEntry(
                "Robinet de lavabo monotrou classique noir mat avec bonde",
                "Bain Dépôt",
                "https://www.baindepot.com/robinet-de-lavabo-monotrou-classique-avec-bonde-f-5021-3.html?pid=9885",
                129,
                "Prix observé sur Bain Dépôt en mars 2026"
            ),
            createSupplierEntry(
                "Robinet mitigeur de lavabo Rinza par MOEN noir mat montage comptoir homologué WaterSense",
                "RONA",
                "https://www.rona.ca/fr/produit/robinet-mitigeur-de-lavabo-rinza-par-moen-noir-mat-montage-comptoir-homologue-watersense-84627bl-15025766",
                0,
                "Fiche produit relevée sur RONA en avril 2026",
                {
                    supplierId: "rona",
                    imageUrl: "https://cdn.rona.ca/images/15025766_L.jpg",
                    productReference: createComparableProductReference({
                        category: "Robinetterie",
                        title: "Robinet mitigeur de lavabo Rinza par MOEN noir mat",
                        summary: "Robinet de lavabo noir mat au profil contemporain pour comptoir.",
                        material: "métal",
                        dominantColor: "noir",
                        finish: "mat",
                        style: "contemporain",
                        shape: "linéaire",
                        mountingStyle: "monotrou",
                        keyAttributes: ["WaterSense", "levier unique", "comptoir"],
                        searchKeywords: ["robinet lavabo", "noir mat", "monotrou"]
                    })
                }
            ),
            createSupplierEntry(
                "Robinet de lavabo 1 poignée Rinaldo noir",
                "Canac",
                "https://www.canac.ca/canac/fr/2/p/robinet-de-lavabo-1-poignee-rinaldo-noir/3051918",
                0,
                "Fiche produit relevée sur Canac en avril 2026",
                {
                    supplierId: "canac",
                    imageUrl: "https://res.cloudinary.com/canac-prod/image/upload/f_auto,q_auto/3051918_1",
                    productReference: createComparableProductReference({
                        category: "Robinetterie",
                        title: "Robinet de lavabo 1 poignée Rinaldo noir",
                        summary: "Robinet de lavabo noir à poignée unique et silhouette simple.",
                        material: "métal",
                        dominantColor: "noir",
                        finish: "mat",
                        style: "moderne",
                        mountingStyle: "monotrou",
                        keyAttributes: ["1 poignée", "lavabo", "noir"],
                        searchKeywords: ["robinet lavabo", "poignée unique", "noir"]
                    })
                }
            )
        ],
        default: [
            createSupplierEntry(
                "Pfister Ferris Single Handle Bathroom Faucet in Black",
                "Home Depot Canada",
                "https://www.homedepot.ca/product/pfister-ferris-single-handle-4-inch-centerset-single-hole-bathroom-faucet-vanity-tap-in-black-drain-deckplate-incl-/1001564744",
                134,
                "Repère relevé sur la page de recherche Home Depot en mars 2026"
            ),
            createSupplierEntry(
                "Robinet de lavabo 4 po noir mat aux lignes arrondies ORLI",
                "Bain Dépôt",
                "https://www.baindepot.com/robinet-de-lavabo-aux-lignes-arrondies-f55-5512.html?pid=9852",
                89,
                "Prix observé sur Bain Dépôt en mars 2026"
            ),
            createSupplierEntry(
                "BERIC 1 Handle Bathroom Faucet, Chrome",
                "Patrick Morin",
                "https://www.patrickmorin.com/en/beric-1-handle-bathroom-faucet-chrome-2069831",
                0,
                "Fiche produit relevée sur Patrick Morin en avril 2026",
                {
                    supplierId: "patrickMorin",
                    imageUrl: "https://patrickmorin.com/media/catalog/product/1/-/1-2069831-fr.jpg?width=800&height=&canvas=800,&optimize=medium&bg-color=255,255,255&fit=bounds",
                    productReference: createComparableProductReference({
                        category: "Robinetterie",
                        title: "BERIC 1 Handle Bathroom Faucet, Chrome",
                        summary: "Robinet de lavabo chrome à poignée unique pour salle de bain contemporaine.",
                        material: "métal",
                        dominantColor: "chrome",
                        finish: "brillant",
                        style: "contemporain",
                        mountingStyle: "monotrou",
                        keyAttributes: ["lavabo", "salle de bain", "chrome"],
                        searchKeywords: ["robinet lavabo", "bathroom faucet", "chrome"]
                    })
                }
            )
        ]
    },
    Miroir: {
        default: [
            createSupplierEntry(
                "Miroir de salle de bains rond noir mat Iso par MOEN de 24 po",
                "RONA",
                "https://www.rona.ca/fr/produit/miroir-de-salle-de-bains-rond-noir-mat-iso-par-moen-de-24-po-dn0792bl-15025893",
                0,
                "Fiche produit relevée sur RONA en avril 2026",
                {
                    supplierId: "rona",
                    imageUrl: "https://cdn.rona.ca/images/15025893_L.jpg",
                    productReference: createComparableProductReference({
                        category: "Miroir",
                        title: "Miroir de salle de bains rond noir mat Iso par MOEN de 24 po",
                        summary: "Miroir rond noir mat à cadre fin pour salle de bain contemporaine.",
                        dominantColor: "noir",
                        finish: "mat",
                        style: "minimaliste",
                        shape: "rond",
                        keyAttributes: ["cadre fin", "24 po", "salle de bain"],
                        searchKeywords: ["miroir rond", "noir mat", "cadre noir"]
                    })
                }
            ),
            createSupplierEntry(
                "Miroir rectangulaire avec cadre en aluminium noir 17 po x 53 po",
                "Canac",
                "https://www.canac.ca/canac/fr/p/miroir-rectangulaire-avec-cadre-en-aluminium-noir-17-po-x-53-po/11003027/",
                0,
                "Fiche produit relevée sur Canac en avril 2026",
                {
                    supplierId: "canac",
                    imageUrl: "https://res.cloudinary.com/canac-prod/image/upload/f_auto,q_auto/11003027_1",
                    productReference: createComparableProductReference({
                        category: "Miroir",
                        title: "Miroir rectangulaire avec cadre en aluminium noir 17 po x 53 po",
                        summary: "Grand miroir rectangulaire noir au cadre aluminium épuré.",
                        material: "aluminium",
                        dominantColor: "noir",
                        finish: "mat",
                        style: "contemporain",
                        shape: "rectangulaire",
                        keyAttributes: ["cadre aluminium", "17 x 53 po"],
                        searchKeywords: ["miroir rectangulaire", "cadre noir", "aluminium"]
                    })
                }
            )
        ],
        led: [
            createSupplierEntry(
                "Miroir de salle de bain GEF Ori ovale à DEL de 24 x 40 po avec cadre noir",
                "RONA",
                "https://www.rona.ca/fr/produit/miroir-de-salle-de-bain-gef-ori-ovale-a-del-de-24-x-40-po-avec-cadre-noir-mbovled24mir-332104417",
                0,
                "Fiche produit relevée sur RONA en avril 2026",
                {
                    supplierId: "rona",
                    imageUrl: "https://cdn.rona.ca/webassets/images/332104417_FrontFacingImage_frCA_l.jpg",
                    productReference: createComparableProductReference({
                        category: "Miroir",
                        title: "Miroir de salle de bain GEF Ori ovale à DEL de 24 x 40 po avec cadre noir",
                        summary: "Miroir ovale noir avec DEL intégré pour ambiance douce et contemporaine.",
                        dominantColor: "noir",
                        finish: "mat",
                        style: "contemporain",
                        shape: "ovale",
                        keyAttributes: ["DEL intégré", "24 x 40 po", "cadre noir"],
                        searchKeywords: ["miroir DEL", "miroir ovale", "noir mat"]
                    })
                }
            ),
            createSupplierEntry(
                "Miroir rectangulaire avec cadre en aluminium noir 17 po x 53 po",
                "Canac",
                "https://www.canac.ca/canac/fr/p/miroir-rectangulaire-avec-cadre-en-aluminium-noir-17-po-x-53-po/11003027/",
                0,
                "Fiche produit relevée sur Canac en avril 2026",
                {
                    supplierId: "canac",
                    imageUrl: "https://res.cloudinary.com/canac-prod/image/upload/f_auto,q_auto/11003027_1",
                    productReference: createComparableProductReference({
                        category: "Miroir",
                        title: "Miroir rectangulaire avec cadre en aluminium noir 17 po x 53 po",
                        summary: "Miroir rectangulaire noir au cadre fin pour composition moderne.",
                        material: "aluminium",
                        dominantColor: "noir",
                        finish: "mat",
                        style: "minimaliste",
                        shape: "rectangulaire",
                        keyAttributes: ["cadre noir", "format vertical"],
                        searchKeywords: ["miroir noir", "rectangulaire", "vertical"]
                    })
                }
            )
        ]
    },
    Éclairage: {
        default: [
            createSupplierEntry(
                "Luminaire pour meuble salle de bains Edinburgh Globe Electric noir mat 24 po à DEL intégrées",
                "RONA",
                "https://www.rona.ca/fr/produit/luminaire-pour-meuble-salle-de-bains-edinburgh-globe-electric-noir-mat-24-po-19-w-a-del-integrees-a-intensite-variable-91003463-332076564",
                0,
                "Fiche produit relevée sur RONA en avril 2026",
                {
                    supplierId: "rona",
                    imageUrl: "https://cdn.rona.ca/webassets/images/332076564_FrontFacingImage_frCA_l.jpg",
                    productReference: createComparableProductReference({
                        category: "Éclairage",
                        title: "Luminaire pour meuble salle de bains Edinburgh Globe Electric noir mat 24 po à DEL intégrées",
                        summary: "Barre de vanité noire à DEL intégrées pour salle de bain moderne.",
                        dominantColor: "noir",
                        finish: "mat",
                        style: "contemporain",
                        shape: "linéaire",
                        keyAttributes: ["DEL intégré", "24 po", "intensité variable"],
                        searchKeywords: ["luminaire vanité", "DEL", "noir mat"]
                    })
                }
            ),
            createSupplierEntry(
                "Luminaire pour meuble-lavabo au DEL noir 24\"",
                "Bain Dépôt",
                "https://www.baindepot.com/luminaire-pour-meuble-lavabo-au-del-noir-50104-bk.html",
                0,
                "Fiche produit relevée sur Bain Dépôt en avril 2026",
                {
                    supplierId: "bainDepot",
                    imageUrl: "https://www.baindepot.com/media/catalog/product/5/0/50104_BK_01a2.jpg",
                    productReference: createComparableProductReference({
                        category: "Éclairage",
                        title: "Luminaire pour meuble-lavabo au DEL noir 24\"",
                        summary: "Barre lumineuse noire DEL pour meuble-lavabo et miroir.",
                        dominantColor: "noir",
                        finish: "mat",
                        style: "moderne",
                        shape: "linéaire",
                        keyAttributes: ["24 po", "DEL", "vanité"],
                        searchKeywords: ["luminaire vanité", "DEL", "noir"]
                    })
                }
            ),
            createSupplierEntry(
                "FLEMINGS Ceiling Swivel Light, 1 Head, black",
                "Patrick Morin",
                "https://www.patrickmorin.com/en/flemings-ceiling-swivel-light-1-head-black-6955513",
                0,
                "Fiche produit relevée sur Patrick Morin en avril 2026",
                {
                    supplierId: "patrickMorin",
                    imageUrl: "https://patrickmorin.com/media/catalog/product/1/-/1-6955513-fr.jpg?width=800&height=&canvas=800,&optimize=medium&bg-color=255,255,255&fit=bounds",
                    productReference: createComparableProductReference({
                        category: "Éclairage",
                        title: "FLEMINGS Ceiling Swivel Light, 1 Head, black",
                        summary: "Spot noir orientable à tête unique pour éclairage d'accent moderne.",
                        dominantColor: "noir",
                        finish: "mat",
                        style: "industriel",
                        shape: "linéaire",
                        keyAttributes: ["tête orientable", "plafond", "spot"],
                        searchKeywords: ["spot noir", "ceiling light", "orientable"]
                    })
                }
            )
        ]
    },
    Bain: {
        freestanding: [
            createSupplierEntry(
                "Bain autoportant UBERHAUS ovale blanc 66,93 po x 31,5 po",
                "RONA",
                "https://www.rona.ca/fr/produit/bain-autoportant-uberhaus-ovale-blanc-66-93-po-x-31-5-po-mv-023d-t-17855005",
                0,
                "Fiche produit relevée sur RONA en avril 2026",
                {
                    supplierId: "rona",
                    imageUrl: "https://cdn.rona.ca/images/17855005_L.jpg",
                    productReference: createComparableProductReference({
                        category: "Bain",
                        title: "Bain autoportant UBERHAUS ovale blanc 66,93 po x 31,5 po",
                        summary: "Baignoire autoportante ovale blanche au profil doux et contemporain.",
                        material: "acrylique",
                        dominantColor: "blanc",
                        finish: "brillant",
                        style: "contemporain",
                        shape: "ovale",
                        mountingStyle: "autoportant",
                        keyAttributes: ["66,93 po", "ovale", "autoportant"],
                        searchKeywords: ["bain autoportant", "blanc", "ovale"]
                    })
                }
            ),
            createSupplierEntry(
                "Baignoire autoportante Éternité 59 1/16 po x 31 1/2 po TASSILI",
                "Canac",
                "https://www.canac.ca/canac/fr/2/p/baignoire-autoportante-eternite-59-116-po-x-31-12-po-tassili/33003614",
                0,
                "Fiche produit relevée sur Canac en avril 2026",
                {
                    supplierId: "canac",
                    imageUrl: "https://res.cloudinary.com/canac-prod/image/upload/f_auto,q_auto/33003614_WH_A_BAIN_AUTOPORTAN__ETERNITE_1",
                    productReference: createComparableProductReference({
                        category: "Bain",
                        title: "Baignoire autoportante Éternité 59 1/16 po x 31 1/2 po TASSILI",
                        summary: "Bain autoportant blanc compact au profil contemporain.",
                        material: "acrylique",
                        dominantColor: "blanc",
                        finish: "brillant",
                        style: "moderne",
                        shape: "ovale",
                        mountingStyle: "autoportant",
                        keyAttributes: ["59 po", "compact", "autoportant"],
                        searchKeywords: ["baignoire autoportante", "blanche", "ovale"]
                    })
                }
            ),
            createSupplierEntry(
                "Bain autoportant 63\" blanc mat SYDNEY",
                "Bain Dépôt",
                "https://www.baindepot.com/bain-autoportant-63-blanc-mat-sydney-bfs-759mwh.html",
                0,
                "Fiche produit relevée sur Bain Dépôt en avril 2026",
                {
                    supplierId: "bainDepot",
                    imageUrl: "https://www.baindepot.com/media/catalog/product/B/F/BFS_759MWH_bc61.jpg",
                    productReference: createComparableProductReference({
                        category: "Bain",
                        title: "Bain autoportant 63\" blanc mat SYDNEY",
                        summary: "Baignoire autoportante blanc mat avec silhouette douce et spa.",
                        material: "acrylique",
                        dominantColor: "blanc",
                        finish: "mat",
                        style: "spa",
                        shape: "ovale",
                        mountingStyle: "autoportant",
                        keyAttributes: ["63 po", "blanc mat", "spa"],
                        searchKeywords: ["bain autoportant", "blanc mat", "spa"]
                    })
                }
            )
        ],
        alcove: [
            createSupplierEntry(
                "Baignoire en alcôve Bosca par MAAX de 60 po x 32 po en acrylique blanc avec drain à gauche",
                "RONA",
                "https://www.rona.ca/fr/produit/baignoire-en-alcove-bosca-par-maax-de-60-po-x-32-po-en-acrylique-blanc-avec-drain-a-gauche-330756863",
                0,
                "Fiche produit relevée sur RONA en avril 2026",
                {
                    supplierId: "rona",
                    imageUrl: "https://cdn.rona.ca/webassets/images/330756863_MainImage_frCA_l.jpg",
                    productReference: createComparableProductReference({
                        category: "Bain",
                        title: "Baignoire en alcôve Bosca par MAAX de 60 po x 32 po en acrylique blanc",
                        summary: "Baignoire blanche en alcôve pour bain-douche ou configuration encastrée.",
                        material: "acrylique",
                        dominantColor: "blanc",
                        finish: "brillant",
                        style: "contemporain",
                        shape: "rectangulaire",
                        mountingStyle: "alcôve",
                        keyAttributes: ["60 x 32 po", "drain gauche", "alcôve"],
                        searchKeywords: ["baignoire alcôve", "blanche", "bain-douche"]
                    })
                }
            ),
            createSupplierEntry(
                "Baignoire alcôve Nord drain à droite 60 po x 30 po",
                "Canac",
                "https://www.canac.ca/canac/fr/2/p/baignoire-alcove-nord-drain-a-droite-60-po-x-30-po/33002969",
                0,
                "Fiche produit relevée sur Canac en avril 2026",
                {
                    supplierId: "canac",
                    imageUrl: "https://res.cloudinary.com/canac-prod/image/upload/f_auto,q_auto/33002969_3",
                    productReference: createComparableProductReference({
                        category: "Bain",
                        title: "Baignoire alcôve Nord drain à droite 60 po x 30 po",
                        summary: "Baignoire alcôve blanche compacte compatible bain-douche.",
                        material: "acrylique",
                        dominantColor: "blanc",
                        finish: "brillant",
                        style: "sobre",
                        shape: "rectangulaire",
                        mountingStyle: "alcôve",
                        keyAttributes: ["60 x 30 po", "drain à droite", "bain-douche"],
                        searchKeywords: ["baignoire alcôve", "bain-douche", "blanche"]
                    })
                }
            ),
            createSupplierEntry(
                "Bain en alcôve à tablier GORDON 60\" x 30\" x 16\" (drain à droite)",
                "Bain Dépôt",
                "https://www.baindepot.com/bain-en-alcove-a-tablier-gordon-60po-x-30po-drain-a-droite-bap-2856r.html",
                0,
                "Fiche produit relevée sur Bain Dépôt en avril 2026",
                {
                    supplierId: "bainDepot",
                    imageUrl: "https://www.baindepot.com/media/catalog/product/B/A/BAP_2856R_4f71.jpg",
                    productReference: createComparableProductReference({
                        category: "Bain",
                        title: "Bain en alcôve à tablier GORDON 60\" x 30\" x 16\" (drain à droite)",
                        summary: "Bain blanc en alcôve avec tablier intégré pour configuration bain-douche.",
                        material: "acrylique",
                        dominantColor: "blanc",
                        finish: "brillant",
                        style: "classique",
                        shape: "rectangulaire",
                        mountingStyle: "alcôve",
                        keyAttributes: ["tablier intégré", "60 po", "drain à droite"],
                        searchKeywords: ["bain alcôve", "bain-douche", "tablier"]
                    })
                }
            )
        ]
    }
};

const KITCHEN_COMPARABLES = {
    Comptoirs: {
        laminate: {
            standard: [
                createCountertopSupplierEntry(
                    "HDG 6 ft. Laminate Countertop Carrara Marble with ABS Edge",
                    "Home Depot Canada",
                    "https://www.homedepot.ca/product/hdg-6-ft-laminate-countertop-carrara-marble-with-abs-edge/1001581462",
                    99,
                    72,
                    25.5,
                    "Prix observé sur Home Depot Canada en mars 2026"
                ),
                createCountertopSupplierEntry(
                    "HDG 8 ft. Laminate Countertop Carrara Marble with ABS Edge",
                    "Home Depot Canada",
                    "https://www.homedepot.ca/product/hdg-8-ft-laminate-countertop-carrara-marble-with-abs-edge/1001581466",
                    149,
                    96,
                    25.5,
                    "Prix observé sur Home Depot Canada en mars 2026"
                ),
                createCountertopSupplierEntry(
                    "Dimensions 96 in. / 8' Fractured Marble Laminate Countertop Kit with Ora Eased Edge",
                    "Home Depot Canada",
                    "https://www.homedepot.ca/product/dimensions-96-in-8-fractured-marble-laminate-countertop-kit-with-ora-eased-edge/1001953118",
                    289,
                    96,
                    25.5,
                    "Prix observé sur Home Depot Canada en mars 2026"
                ),
                createCountertopSupplierEntry(
                    "EKBACKEN Comptoir, blanc marbre/stratifié, 249x2.8 cm (98x1 1/8 \")",
                    "IKEA Canada",
                    "https://www.ikea.com/ca/fr/p/ekbacken-comptoir-blanc-marbre-stratifie-90609036/",
                    119,
                    98,
                    25.5,
                    "Prix observé sur IKEA Canada en mars 2026"
                ),
                createCountertopSupplierEntry(
                    "EKBACKEN Comptoir, noir/stratifié, 249x2.8 cm (98x1 1/8 \")",
                    "IKEA Canada",
                    "https://www.ikea.com/ca/fr/p/ekbacken-comptoir-noir-stratifie-50589672/",
                    119,
                    98,
                    25.5,
                    "Prix observé sur IKEA Canada en mars 2026"
                ),
                createCountertopSupplierEntry(
                    "SÄLJAN Comptoir, gris foncé effet pierre/stratifié, 249x3.8 cm (98x1 1/2 \")",
                    "IKEA Canada",
                    "https://www.ikea.com/ca/fr/p/saeljan-comptoir-gris-fonce-eff-pierre-stratifie-10604330/",
                    129,
                    98,
                    25.5,
                    "Prix observé sur IKEA Canada en mars 2026"
                ),
                createCountertopSupplierEntry(
                    "SÄLJAN Comptoir, blanc/gris clair effet pierre/stratifié, 249x3.8 cm (98x1 1/2 \")",
                    "IKEA Canada",
                    "https://www.ikea.com/ca/fr/p/saeljan-comptoir-blanc-gris-clair-eff-pierre-stratifie-70556883/",
                    139,
                    98,
                    25.5,
                    "Prix observé sur IKEA Canada en mars 2026"
                ),
                createCountertopSupplierEntry(
                    "JÄRSTORP Comptoir, blanc/stratifié, 188x2.8 cm (74x1 1/8 \")",
                    "IKEA Canada",
                    "https://www.ikea.com/ca/fr/p/jaerstorp-comptoir-blanc-stratifie-00589655/",
                    69,
                    74,
                    25.5,
                    "Prix observé sur IKEA Canada en mars 2026"
                )
            ],
            island: [
                createCountertopSupplierEntry(
                    "EKBACKEN Comptoir îlot cuisine, blanc marbré/stratifié, 188x107x3 cm (74x42x1 1/8 \")",
                    "IKEA Canada",
                    "https://www.ikea.com/ca/fr/p/ekbacken-comptoir-ilot-cuisine-blanc-marbre-stratifie-00609026/",
                    169,
                    74,
                    42,
                    "Prix observé sur IKEA Canada en mars 2026"
                ),
                createCountertopSupplierEntry(
                    "EKBACKEN Comptoir îlot cuisine, gris effet granito/stratifié, 188x107x3 cm (74x42x1 1/8 \")",
                    "IKEA Canada",
                    "https://www.ikea.com/ca/fr/p/ekbacken-comptoir-ilot-cuisine-gris-effet-granito-stratifie-80609008/",
                    169,
                    74,
                    42,
                    "Prix observé sur IKEA Canada en mars 2026"
                ),
                createCountertopSupplierEntry(
                    "SÄLJAN Comptoir îlot cuisine, effet chêne/stratifié, 188x107x4 cm (74x42x1 1/2 \")",
                    "IKEA Canada",
                    "https://www.ikea.com/ca/fr/p/saeljan-comptoir-ilot-cuisine-eff-chene-stratifie-00499122/",
                    199,
                    74,
                    42,
                    "Prix observé sur IKEA Canada en mars 2026"
                )
            ]
        },
        wood: {
            standard: [
                createCountertopSupplierEntry(
                    "KARLBY Comptoir, chêne/plaqué, 188x3.8 cm (74x1 1/2 \")",
                    "IKEA Canada",
                    "https://www.ikea.com/ca/fr/p/karlby-comptoir-chene-plaque-70335207/",
                    199,
                    74,
                    25.5,
                    "Prix observé sur IKEA Canada en mars 2026"
                ),
                createCountertopSupplierEntry(
                    "KARLBY Comptoir, noyer/plaqué, 188x3.8 cm (74x1 1/2 \")",
                    "IKEA Canada",
                    "https://www.ikea.com/ca/fr/p/karlby-comptoir-noyer-plaque-50335208/",
                    269,
                    74,
                    25.5,
                    "Prix observé sur IKEA Canada en mars 2026"
                ),
                createCountertopSupplierEntry(
                    "MÖLLEKULLA Comptoir, chêne/plaqué, 188x3.8 cm (74x1 1/2 \")",
                    "IKEA Canada",
                    "https://www.ikea.com/ca/fr/p/moellekulla-comptoir-chene-plaque-00301135/",
                    269,
                    74,
                    25.5,
                    "Prix observé sur IKEA Canada en mars 2026"
                ),
                createCountertopSupplierEntry(
                    "PINNARP Comptoir, frêne/plaqué, 249x3.8 cm (98x1 1/2 \")",
                    "IKEA Canada",
                    "https://www.ikea.com/ca/fr/p/pinnarp-comptoir-frene-plaque-50372314/",
                    319,
                    98,
                    25.5,
                    "Prix observé sur IKEA Canada en mars 2026"
                )
            ],
            island: []
        }
    },
    Armoires: {
        default: [
            // --- Blanc / White ---
            createSupplierEntry(
                "SEKTION Arm inf 2 faces/3 tiroirs, blanc mélamine MDF/Maximera Veddinge blanc",
                "IKEA Canada",
                "https://www.ikea.com/ca/fr/p/sektion-arm-inf-2-faces-3-tiroirs-blanc-maximera-veddinge-blanc-s49036154/",
                323,
                "Armoire base blanc mat shaker MDF mélamine",
                { imageUrl: "https://www.ikea.com/ca/fr/images/products/sektion-arm-inf-2-faces-3-tiroirs-blanc-maximera-veddinge-blanc__0306115_pe512502_s5.jpg?f=xl" }
            ),
            createSupplierEntry(
                "Armoire cuisine inferieure 3 tiroirs 30 po blanc mélamine MDF shaker - Zenito",
                "Bain Dépôt",
                "https://www.baindepot.com/armoire-cuisine-inferieure-trois-tiroirs-30po-x-34-5po-kui-3db30-11.html",
                629,
                "Armoire base blanc mat shaker MDF mélamine",
                { imageUrl: "https://www.baindepot.com/media/catalog/product/K/U/KUI_3DB30_11_861b.jpg?quality=80&fit=bounds&height=&width=" }
            ),
            createSupplierEntry(
                "Armoire cuisine murale 2 portes 24x30 po blanc mélamine MDF shaker - Zenito",
                "Bain Dépôt",
                "https://www.baindepot.com/armoire-de-cuisine-murale-a-deux-portes-24po-x-30po-x-13po-kui-w2430-11.html",
                199,
                "Armoire murale blanc mat shaker MDF mélamine",
                { imageUrl: "https://www.baindepot.com/media/catalog/product/K/U/KUI_W2430_11_8e5b.jpg?quality=80&fit=bounds&height=&width=" }
            ),
            createSupplierEntry(
                "Armoire cuisine garde-manger 24x84 po blanc mélamine MDF shaker - Zenito",
                "Bain Dépôt",
                "https://www.baindepot.com/armoire-de-cuisine-garde-manger-a-deux-portes-24po-x-84po-x-24po-kui-t2484-11.html",
                699,
                "Armoire garde-manger blanc mat shaker MDF mélamine",
                { imageUrl: "https://www.baindepot.com/media/catalog/product/K/U/KUI_T2484_11_4a2c.jpg?quality=80&fit=bounds&height=&width=" }
            ),
            createSupplierEntry(
                "Eurostyle 30 in. W x 35 H Base Cabinet blanc MDF mélamine shaker",
                "Home Depot Canada",
                "https://www.homedepot.ca/product/eurostyle-30-in-w-x-35-h-x-24-d-ready-to-assemble-kitchen-base-cabinet-white/1000683574",
                143,
                "Armoire base blanc mat shaker MDF mélamine",
                { imageUrl: "https://images.homedepot.ca/productimages/p_1000683574.jpg" }
            ),
            createSupplierEntry(
                "Eurostyle 30 in. W x 30 H Wall Cabinet blanc MDF mélamine shaker",
                "Home Depot Canada",
                "https://www.homedepot.ca/product/eurostyle-30-in-w-x-30-h-x-12-d-ready-to-assemble-kitchen-wall-cabinet-white/1000684632",
                98,
                "Armoire murale blanc mat shaker MDF mélamine",
                { imageUrl: "https://images.homedepot.ca/productimages/p_1000684632.jpg" }
            ),
            createSupplierEntry(
                "Armoire cuisine module bas blanc shaker 36 po MDF mélamine",
                "Canac",
                "https://www.canac.ca/canac/fr/2/p/armoire-de-cuisine-module-bas-2-portes-1-tiroir-blanc-shaker-36-po/84003004",
                0,
                "Armoire base blanc mat shaker MDF mélamine",
                { imageUrl: "https://res.cloudinary.com/canac-prod/image/upload/f_auto,q_auto/84003004_1" }
            ),
            createSupplierEntry(
                "Armoire cuisine base 3 tiroirs Uberhaus 30 po blanc mélamine shaker",
                "RONA",
                "https://www.rona.ca/fr/produit/armoire-de-cuisine-de-base-a-3-tiroirs-uberhaus-de-30-po-x-34-1-2-po-en-melamine-blanche-shaker-332011843",
                0,
                "Armoire base blanc mat shaker MDF mélamine",
                { imageUrl: "https://cdn.rona.ca/webassets/images/332011843_FrontFacingImage_frCA_l.jpg" }
            ),
            // --- Gris / Grey ---
            createSupplierEntry(
                "Strasbourg 30 in. W x 35 H Base Cabinet gris MDF mélamine brillant",
                "Home Depot Canada",
                "https://www.homedepot.ca/product/eurostyle-strasbourg-30-in-w-x-35-h-x-24-d-ready-to-assemble-kitchen-2-door-base-cabinet-grey/1001632621",
                359,
                "Armoire base gris brillant lustré MDF mélamine laqué contemporain",
                { imageUrl: "https://images.homedepot.ca/productimages/p_1001632621.jpg" }
            ),
            createSupplierEntry(
                "Strasbourg 30 in. W x 30 H Wall Cabinet gris MDF mélamine brillant",
                "Home Depot Canada",
                "https://www.homedepot.ca/product/eurostyle-strasbourg-30-in-w-x-30-h-x-12-d-ready-to-assemble-kitchen-2-door-wall-cabinet-grey/1001632636",
                314,
                "Armoire murale gris brillant lustré MDF mélamine laqué contemporain",
                { imageUrl: "https://images.homedepot.ca/productimages/p_1001632636.jpg" }
            ),
            createSupplierEntry(
                "Strasbourg 30 in. W x 85 H Pantry Cabinet gris MDF mélamine brillant",
                "Home Depot Canada",
                "https://www.homedepot.ca/product/eurostyle-strasbourg-30-in-w-x-85-h-x-24-d-ready-to-assemble-kitchen-6-door-pantry-cabinet-grey/1001736636",
                931,
                "Armoire garde-manger gris brillant lustré MDF mélamine laqué contemporain",
                { imageUrl: "https://images.homedepot.ca/productimages/p_1001736636.jpg" }
            ),
            createSupplierEntry(
                "Armoire cuisine module mural gris shaker 30 po MDF mélamine",
                "Canac",
                "https://www.canac.ca/canac/fr/2/p/armoire-de-cuisine-module-mural-2-portes-blanc-shaker-30-po/84003016",
                0,
                "Armoire murale gris MDF mélamine",
                { imageUrl: "https://res.cloudinary.com/canac-prod/image/upload/f_auto,q_auto/84003016_1" }
            ),
            createSupplierEntry(
                "Armoire cuisine murale Uberhaus 15x30 po gris mélamine",
                "RONA",
                "https://www.rona.ca/fr/produit/armoire-de-cuisine-murale-1-porte-uberhaus-de-15-po-x-30-po-en-melamine-blanche-shaker-332011836",
                0,
                "Armoire murale gris MDF mélamine",
                { imageUrl: "https://cdn.rona.ca/webassets/images/332011836_FrontFacingImage_frCA_l.jpg" }
            ),
            // --- Noir / Black ---
            createSupplierEntry(
                "Armoire cuisine inferieure 36 po noir MDF mélamine laqué contemporain",
                "Bain Dépôt",
                "https://www.baindepot.com/armoire-de-cuisine-inferieure-36po-a-evier-de-cuisine-33po-farmhouse-kui-bhs3336-2-11.html",
                439,
                "Armoire base noir mat MDF mélamine laqué contemporain",
                { imageUrl: "https://www.baindepot.com/media/catalog/product/K/U/KUI_BHS3336_2_11_1857.jpg?quality=80&fit=bounds&height=&width=" }
            ),
            createSupplierEntry(
                "Eurostyle 36 in. W x 35 H Base Cabinet noir MDF mélamine",
                "Home Depot Canada",
                "https://www.homedepot.ca/product/eurostyle-36-in-w-x-35-h-x-24-d-ready-to-assemble-kitchen-base-cabinet-white/1000683577",
                163,
                "Armoire base noir mat MDF mélamine laqué contemporain",
                { imageUrl: "https://images.homedepot.ca/productimages/p_1000683577.jpg" }
            )
        ]
    },
    Évier: {
        blackSingle: [
            createSupplierEntry(
                "Kraus 31 1/5 Inch Dual Mount Single Bowl Black Onyx Granite Kitchen Sink",
                "Home Depot Canada",
                "https://www.homedepot.ca/product/kraus-31-1-5-inch-dual-mount-single-bowl-black-onyx-granite-kitchen-sink/1000807161",
                405,
                "Prix observé sur Home Depot Canada en mars 2026"
            ),
            createSupplierEntry(
                "Kraus Undermount Granite Composite 32-inch Single Basin Kitchen Sink Kit in Black",
                "Home Depot Canada",
                "https://www.homedepot.ca/product/kraus-undermount-granite-composite-32-inch-single-basin-kitchen-sink-kit-in-black/1000807164",
                405,
                "Prix observé sur Home Depot Canada en mars 2026"
            ),
            createSupplierEntry(
                "Blanco VISION SILGRANIT 24 in. Single Bowl Drop-In/Undermount Kitchen Sink - Coal Black",
                "Home Depot Canada",
                "https://www.homedepot.ca/product/blanco-vision-silgranit-24-in-single-bowl-drop-in-undermount-kitchen-sink-coal-black/1001639281",
                430,
                "Repère direct Home Depot Canada en mars 2026"
            )
        ],
        farmhouse: [
            createSupplierEntry(
                "HAVSEN Evier a tablier, blanc",
                "IKEA Canada",
                "https://www.ikea.com/ca/fr/p/havsen-evier-a-tablier-blanc-40359228/",
                219,
                "Prix observé sur fiche produit IKEA en mars 2026"
            ),
            createSupplierEntry(
                "Evier de cuisine a tablier frontal reversible en argile refractaire blanche 33 po x 18 po",
                "Bain Dépôt",
                "https://www.baindepot.com/evier-de-cuisine-a-tablier-frontal-reversible-en-ceramique-blanche-ksn.html?pid=10940",
                369,
                "Prix observé sur Bain Dépôt en mars 2026"
            ),
            createSupplierEntry(
                "Evier de cuisine a tablier frontal reversible en argile refractaire blanche 30 po x 18 po",
                "Bain Dépôt",
                "https://www.baindepot.com/evier-de-cuisine-a-tablier-frontal-reversible-en-ceramique-blanche-ksn.html?pid=10939",
                539,
                "Prix observé sur Bain Dépôt en mars 2026"
            )
        ],
        default: [
            createSupplierEntry(
                "Evier de cuisine sous plan a cuve simple en argile refractaire 32 po x 19 po",
                "Bain Dépôt",
                "https://www.baindepot.com/evier-de-cuisine-simple-sous-plan-porcelaine-32po-x-19po-ksu3219c-wh.html",
                399,
                "Prix observé sur Bain Dépôt en mars 2026"
            ),
            createSupplierEntry(
                "Evier de cuisine sur plan a cuve double en acier inoxydable noir 30 po x 20 po",
                "Bain Dépôt",
                "https://www.baindepot.com/evier-de-cuisine-double-sur-plan-ou-sous-plan-30-x-20-kstd3020.html?pid=18067",
                359,
                "Prix observé sur Bain Dépôt en mars 2026"
            ),
            createSupplierEntry(
                "Kit evier de cuisine sous plan 28 po x 18 po avec robinet et accessoires",
                "Bain Dépôt",
                "https://www.baindepot.com/kit-evier-cuisine-sous-plan-28x18-cuve-simple.html?pid=26269",
                379,
                "Prix observé sur Bain Dépôt en mars 2026"
            )
        ]
    },
    Hotte: {
        underCabinet: [
            createSupplierEntry(
                "UTDRAGBAR Hotte sous armoire, acier inox",
                "IKEA Canada",
                "https://www.ikea.com/ca/fr/p/utdragbar-hotte-sous-armoire-acier-inox-90462138/",
                599,
                "Prix observé sur IKEA Canada en mars 2026"
            ),
            createSupplierEntry(
                "GENOMDRIVA Hotte sous armoire, acier inox",
                "IKEA Canada",
                "https://www.ikea.com/ca/fr/p/genomdriva-hotte-sous-armoire-acier-inox-30462136/",
                159,
                "Prix observé sur IKEA Canada en mars 2026"
            ),
            createSupplierEntry(
                "Vissani 30-inch 320CFM Convertible Under Cabinet Range Hood with 3-Speed Setting in Stainless Steel",
                "Home Depot Canada",
                "https://www.homedepot.ca/product/vissani-30-inch-320cfm-convertible-under-cabinet-range-hood-with-3-speed-setting-in-stainless-steel/1001631294",
                258,
                "Prix observé sur Home Depot Canada en mars 2026"
            )
        ],
        wallMounted: [
            createSupplierEntry(
                "VINSTGIVANDE Hotte murale, acier inox",
                "IKEA Canada",
                "https://www.ikea.com/ca/fr/p/vinstgivande-hotte-murale-acier-inox-50466001/",
                799,
                "Prix observé sur IKEA Canada en mars 2026"
            ),
            createSupplierEntry(
                "ALLMÄNBILDAD Hotte murale, acier inox",
                "IKEA Canada",
                "https://www.ikea.com/ca/fr/p/allmaenbildad-hotte-murale-acier-inox-70462144/",
                1199,
                "Prix observé sur IKEA Canada en mars 2026"
            ),
            createSupplierEntry(
                "LUFTBUREN Hotte murale, acier inox",
                "IKEA Canada",
                "https://www.ikea.com/ca/fr/p/luftburen-hotte-murale-acier-inox-20462146/",
                899,
                "Prix observé sur IKEA Canada en mars 2026"
            )
        ],
        ceiling: [
            createSupplierEntry(
                "UNDANTAG Hotte plafond, acier inox/verre",
                "IKEA Canada",
                "https://www.ikea.com/ca/fr/p/undantag-hotte-plafond-acier-inox-verre-10462137/",
                1499,
                "Prix observé sur IKEA Canada en mars 2026"
            )
        ],
        default: [
            createSupplierEntry(
                "Hotte de cuisiniere 30 po Uberhaus sous-armoire en acier inoxydable",
                "RONA",
                "https://www.rona.ca/fr/produit/hotte-de-cuisiniere-30-po-uberhaus-sous-armoire-en-acier-inoxydable-prise-dair-ascendante-21007649",
                0,
                "RONA"
            ),
            createSupplierEntry(
                "Hotte de cuisine murale en acier inoxydable 30 po",
                "Canac",
                "https://www.canac.ca/canac/fr/2/p/hotte-de-cuisine-murale-en-acier-inoxydable-30-po/61002050",
                0,
                "Canac"
            ),
            createSupplierEntry(
                "Hotte de cuisine murale GEF noir 30 po",
                "RONA",
                "https://www.rona.ca/fr/produit/hotte-de-cuisine-murale-gef-de-30-po-noire-prise-d-air-ascendante-330693816",
                0,
                "RONA"
            )
        ]
    },
    "Cuisinière / Plaque": {
        default: [
            createSupplierEntry(
                "ORMINGE Cuisiniere a surface vitroceramique, acier inox, 24 po",
                "IKEA Canada",
                "https://www.ikea.com/ca/fr/p/oerminge-cuisiniere-a-surface-vitroceramique-acier-inox-10591021/",
                999,
                "Prix observé sur fiche produit IKEA en mars 2026"
            ),
            createSupplierEntry(
                "ORMINGE Cuisiniere a tabl cuisson induction, acier inox, 24 po",
                "IKEA Canada",
                "https://www.ikea.com/ca/fr/p/oerminge-cuisiniere-a-tabl-cuisson-induction-acier-inox-20591092/",
                1799,
                "Prix observé sur fiche produit IKEA en mars 2026"
            ),
            createSupplierEntry(
                "SNESSLINGE Cuisiniere a surface vitroceramique, acier inox, 30 po",
                "IKEA Canada",
                "https://www.ikea.com/ca/fr/p/snesslinge-cuisiniere-a-surface-vitroceramique-acier-inox-80591070/",
                2349,
                "Prix observé sur fiche produit IKEA en mars 2026"
            ),
            createSupplierEntry(
                "GE 30 in 5.0 cu ft Electric Range with Self-Cleaning Oven Stainless Steel",
                "Home Depot Canada",
                "https://www.homedepot.ca/product/ge-30-in-5-0-cu-ft-electric-range-with-self-cleaning-oven-in-stainless-steel/1001223281",
                949,
                "Prix observé sur Home Depot Canada en mars 2026"
            ),
            createSupplierEntry(
                "Samsung 30 in 6.3 cu ft Slide-In Induction Range Self-Cleaning Stainless Steel",
                "Home Depot Canada",
                "https://www.homedepot.ca/product/samsung-30-in-6-3-cu-ft-slide-in-induction-range-with-self-cleaning-oven-in-stainless-steel/1001666804",
                2499,
                "Prix observé sur Home Depot Canada en mars 2026"
            )
        ]
    },
    Réfrigérateur: {
        default: [
            createSupplierEntry(
                "LAGAN Refrigerateur av congel superieur, blanc, 18.0 cu.ft",
                "IKEA Canada",
                "https://www.ikea.com/ca/fr/p/lagan-refrigerateur-av-congel-superieur-blanc-30587626/",
                799,
                "Prix observé sur fiche produit IKEA en mars 2026"
            ),
            createSupplierEntry(
                "BERGSNAS Refrigerateur av congel inferieur, couleur inox, 11 cu.ft",
                "IKEA Canada",
                "https://www.ikea.com/ca/fr/p/bergsnaes-refrigerateur-av-congel-inferieur-couleur-inox-60607883/",
                999,
                "Prix observé sur fiche produit IKEA en mars 2026"
            ),
            createSupplierEntry(
                "VALGRUNDAD Refrigerateur av congel inferieur, acier inox, 19 cu.ft",
                "IKEA Canada",
                "https://www.ikea.com/ca/fr/p/vaelgrundad-refrigerateur-av-congel-inferieur-acier-inox-70462158/",
                1299,
                "Prix observé sur fiche produit IKEA en mars 2026"
            ),
            createSupplierEntry(
                "Samsung 30 in 22 cu ft French Door Refrigerator Stainless Steel",
                "Home Depot Canada",
                "https://www.homedepot.ca/product/samsung-30-in-22-cu-ft-french-door-refrigerator-in-stainless-steel/1001644878",
                1499,
                "Prix observé sur Home Depot Canada en mars 2026"
            ),
            createSupplierEntry(
                "GE 33 in 24.8 cu ft French Door Refrigerator Stainless Steel",
                "Home Depot Canada",
                "https://www.homedepot.ca/product/ge-33-in-24-8-cu-ft-french-door-refrigerator-in-stainless-steel/1001223300",
                1799,
                "Prix observé sur Home Depot Canada en mars 2026"
            )
        ]
    },
    Poignées: {
        default: [
            createSupplierEntry(
                "Poignee en T noire pour armoires de cuisine",
                "Bain Dépôt",
                "https://www.baindepot.com/poignee-en-t-noire-pour-armoires-de-cuisine.html",
                5,
                "Prix observé sur Bain Dépôt en mars 2026"
            ),
            createSupplierEntry(
                "Poignee pour armoire en forme de barre Richelieu nickel brosse 7 9/16 po",
                "RONA",
                "https://www.rona.ca/fr/produit/poignee-pour-armoire-en-forme-de-barre-richelieu-de-7-9-16-po-en-nickel-brosse-bp205192195-65099141",
                0,
                "RONA"
            ),
            createSupplierEntry(
                "Poignee en barre pour armoire de cuisine noire 7 9/16 po",
                "Canac",
                "https://www.canac.ca/canac/fr/2/p/poignee-en-barre-pour-armoire-de-cuisine-noire-7-9-16-po/55004067",
                0,
                "Canac"
            ),
            createSupplierEntry(
                "Everbilt 5-1/16 in Matte Black Modern Straight Bar Cabinet Pull",
                "Home Depot Canada",
                "https://www.homedepot.ca/product/everbilt-5-1-16-in-128-mm-matte-black-modern-straight-bar-cabinet-pull/1001664282",
                6,
                "Prix observé sur Home Depot Canada en mars 2026"
            ),
            createSupplierEntry(
                "Everbilt 3 in Brushed Nickel Modern Bar Cabinet Pull",
                "Home Depot Canada",
                "https://www.homedepot.ca/product/everbilt-3-in-76-mm-brushed-nickel-modern-bar-cabinet-pull/1001664280",
                5,
                "Prix observé sur Home Depot Canada en mars 2026"
            ),
            createSupplierEntry(
                "IKEA KALLRÖR Poignee, noir, 241 mm (9 1/2 \")",
                "IKEA Canada",
                "https://www.ikea.com/ca/fr/p/kallroer-poignee-noir-60336515/",
                8,
                "Prix observé sur fiche produit IKEA en mars 2026"
            ),
            createSupplierEntry(
                "IKEA ENERYDA Bouton, couleur chrome, 27 mm",
                "IKEA Canada",
                "https://www.ikea.com/ca/fr/p/eneryda-bouton-couleur-chrome-50347511/",
                4,
                "Prix observé sur fiche produit IKEA en mars 2026"
            )
        ]
    }
};

function getBathroomComparableEntries(targetElement, roomSelections = {}) {
    const normalizedBase = normalizeForMatching(roomSelections["Type de base"]);
    const normalizedToilet = normalizeForMatching(roomSelections.Toilettes);
    const normalizedFaucet = normalizeForMatching(roomSelections.Robinetterie);
    const normalizedShower = normalizeForMatching(roomSelections.Douches);
    const normalizedBath = normalizeForMatching(roomSelections.Bains);
    const normalizedMirror = normalizeForMatching(roomSelections.Miroir);

    if (targetElement === "Toilettes") {
        return normalizedToilet.includes("murale") || normalizedToilet.includes("suspendue")
            ? BATHROOM_COMPARABLES.Toilettes.murale
            : BATHROOM_COMPARABLES.Toilettes.standard;
    }

    if (targetElement === "Meuble lavabo") {
        return normalizedBase.includes("double")
            ? BATHROOM_COMPARABLES["Meuble lavabo"].double
            : BATHROOM_COMPARABLES["Meuble lavabo"].simple;
    }

    if (targetElement === "Robinetterie") {
        return normalizedFaucet.includes("noir")
            ? BATHROOM_COMPARABLES.Robinetterie.noir
            : BATHROOM_COMPARABLES.Robinetterie.default;
    }

    if (targetElement === "Lavabo") {
        return BATHROOM_COMPARABLES.Lavabo.default;
    }

    if (targetElement === "Douche") {
        return normalizedShower.includes("walk") || normalizedShower.includes("italienne") || normalizedShower.includes("verre")
            ? BATHROOM_COMPARABLES.Douche.walkIn
            : BATHROOM_COMPARABLES.Douche.alcove;
    }

    if (targetElement === "Bain") {
        return normalizedBath.includes("alcove") || normalizedBath.includes("douche") || normalizedBath.includes("encastre")
            ? BATHROOM_COMPARABLES.Bain.alcove
            : BATHROOM_COMPARABLES.Bain.freestanding;
    }

    if (targetElement === "Miroir") {
        return normalizedMirror.includes("del") || normalizedMirror.includes("led")
            ? BATHROOM_COMPARABLES.Miroir.led
            : BATHROOM_COMPARABLES.Miroir.default;
    }

    if (targetElement === "Éclairage") {
        return BATHROOM_COMPARABLES.Éclairage.default;
    }

    return [];
}

function getKitchenComparableEntries(targetElement, roomSelections = {}) {
    const normalizedSink = normalizeForMatching(roomSelections.Évier);
    const normalizedHood = normalizeForMatching(roomSelections.Hotte);

    if (targetElement === "Armoires") {
        return KITCHEN_COMPARABLES.Armoires.default;
    }

    if (targetElement === "Dosseret" || targetElement === "Plancher") {
        return getKitchenTileComparableEntries(targetElement, roomSelections);
    }

    if (targetElement === "Évier") {
        if ((normalizedSink.includes("simple") || normalizedSink.includes("single") || normalizedSink.includes("1 bac") || normalizedSink.includes("un bac"))
            && (normalizedSink.includes("noir") || normalizedSink.includes("black") || normalizedSink.includes("mat"))) {
            return KITCHEN_COMPARABLES.Évier.blackSingle;
        }

        return normalizedSink.includes("farmhouse")
            ? KITCHEN_COMPARABLES.Évier.farmhouse
            : KITCHEN_COMPARABLES.Évier.default;
    }

    if (targetElement === "Hotte") {
        if (normalizedHood.includes("murale") || normalizedHood.includes("cheminee")) {
            return KITCHEN_COMPARABLES.Hotte.wallMounted;
        }

        if (normalizedHood.includes("plafond")) {
            return KITCHEN_COMPARABLES.Hotte.ceiling;
        }

        if (normalizedHood.includes("integree") || normalizedHood.includes("sous") || normalizedHood.includes("under")) {
            return KITCHEN_COMPARABLES.Hotte.underCabinet;
        }

        return KITCHEN_COMPARABLES.Hotte.default.length > 0
            ? KITCHEN_COMPARABLES.Hotte.default
            : KITCHEN_COMPARABLES.Hotte.underCabinet;
    }

    if (targetElement === "Cuisinière / Plaque") {
        return KITCHEN_COMPARABLES["Cuisinière / Plaque"].default;
    }

    if (targetElement === "Réfrigérateur") {
        return KITCHEN_COMPARABLES.Réfrigérateur.default;
    }

    if (targetElement === "Poignées") {
        return KITCHEN_COMPARABLES.Poignées.default;
    }

    return [];
}

export function getComparableCatalogEntries({ roomKind, targetElement, selections }) {
    const bankEntries = getComparableProductImageBankEntries({
        roomKind,
        targetElement,
        selections,
        limit: 96
    });
    const recommendedMerchantEntries = getRecommendedMerchantBankEntries({
        roomKind,
        targetElement,
        selections,
        limit: 48
    });

    if (roomKind === "bathroom") {
        return mergeComparableEntries([...recommendedMerchantEntries, ...getBathroomComparableEntries(targetElement, selections)], bankEntries);
    }

    if (roomKind === "kitchen") {
        return mergeComparableEntries([...recommendedMerchantEntries, ...getKitchenComparableEntries(targetElement, selections)], bankEntries);
    }

    return mergeComparableEntries(recommendedMerchantEntries, bankEntries);
}

export function getComparablePriceSignal({ roomKind, targetElement, selections }) {
    const entries = getComparableCatalogEntries({ roomKind, targetElement, selections }).filter((entry) => typeof entry.price === "number");

    if (entries.length === 0) {
        return null;
    }

    const prices = entries.map((entry) => entry.price).sort((left, right) => left - right);

    return {
        low: prices[0],
        high: prices[prices.length - 1],
        sampleCount: prices.length,
        supplierNames: [...new Set(entries.map((entry) => entry.supplierName))],
        entries
    };
}

function createCountertopRateRange(entries = []) {
    if (!Array.isArray(entries) || entries.length === 0) {
        return null;
    }

    const perSquareFootRates = entries
        .filter((entry) => typeof entry.price === "number" && entry.widthInches && entry.depthInches)
        .map((entry) => entry.price / ((entry.widthInches * entry.depthInches) / 144));

    if (perSquareFootRates.length === 0) {
        return null;
    }

    return {
        low: Math.min(...perSquareFootRates),
        high: Math.max(...perSquareFootRates)
    };
}

export function getCountertopSupplierSignal({ materialSelection }) {
    const normalizedSelection = normalizeForMatching(materialSelection);
    const supplierFamily = normalizedSelection.includes("stratif")
        ? "laminate"
        : normalizedSelection.includes("bois")
            ? "wood"
            : null;

    if (!supplierFamily) {
        return null;
    }

    const familyEntries = KITCHEN_COMPARABLES.Comptoirs[supplierFamily];

    if (!familyEntries) {
        return null;
    }

    return {
        family: supplierFamily,
        sourceLabel: "Repères fournisseurs publics IKEA Canada et Home Depot Canada observés en mars 2026",
        standardRate: createCountertopRateRange(familyEntries.standard),
        islandRate: createCountertopRateRange(familyEntries.island) || createCountertopRateRange(familyEntries.standard),
        standardEntries: familyEntries.standard,
        islandEntries: familyEntries.island,
        supplierNames: [...new Set([...familyEntries.standard, ...familyEntries.island].map((entry) => entry.supplierName))]
    };
}