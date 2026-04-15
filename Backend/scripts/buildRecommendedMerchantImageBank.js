const fs = require("fs/promises");
const path = require("path");

const OUTPUT_PATH = path.join(__dirname, "..", "..", "Frontend", "src", "recommendedMerchantImageBank.generated.js");
const NOTE = "Generated recommended merchant product reference";
const TARGET_MINIMUMS = {
    Robinetterie: 3,
    Miroir: 3,
    Douche: 6,
    Bain: 6,
    Toilettes: 3,
    Lavabo: 3,
    Éclairage: 5,
    Armoires: 6,
    "Meuble lavabo": 6,
    Évier: 3,
    Hotte: 3,
    Poignées: 3,
    Comptoirs: 3
};

function normalizeText(value) {
    return String(value || "").trim();
}

function uniqueTextList(values = [], limit = 24) {
    return Array.from(new Set((Array.isArray(values) ? values : [values])
        .map((value) => normalizeText(value))
        .filter(Boolean))).slice(0, limit);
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
        keyAttributes: uniqueTextList(keyAttributes, 12),
        searchKeywords: uniqueTextList(searchKeywords, 16),
        secondaryColors: uniqueTextList(secondaryColors, 4)
    };
}

function createSeed({
    key,
    supplierName,
    supplierId,
    href,
    roomKind,
    targetElement,
    variantKeys = ["default"],
    fetchStrategy = "fallback",
    apiCode = "",
    urlKey = "",
    fallback = {},
    tags = []
}) {
    return {
        key,
        supplierName,
        supplierId,
        href,
        roomKind,
        targetElement,
        variantKeys,
        fetchStrategy,
        apiCode,
        urlKey,
        tags,
        fallback
    };
}

const SEED_DEFINITIONS = [
    // ── Kitchen: Armoires ──────────────────────────────────────────────
    createSeed({
        key: "kitchen-cabinet-baindepot-base-3tiroirs-white",
        supplierName: "Bain Dépôt",
        supplierId: "bainDepot",
        href: "https://www.baindepot.com/armoire-cuisine-inferieure-trois-tiroirs-30po-x-34-5po-kui-3db30-11.html",
        roomKind: "kitchen",
        targetElement: "Armoires",
        variantKeys: ["blanc", "shaker", "base", "default"],
        fetchStrategy: "bainDepotGraphql",
        urlKey: "armoire-cuisine-inferieure-trois-tiroirs-30po-x-34-5po-kui-3db30-11",
        fallback: {
            title: "Armoire de cuisine inférieure à trois tiroirs 30\" x 34.5\" Collection Zenito",
            imageUrl: "https://www.baindepot.com/media/catalog/product/K/U/KUI_3DB30_11_861b.jpg?quality=80&fit=bounds&height=&width=",
            price: 629,
            productReference: createComparableProductReference({
                category: "Armoires",
                title: "Armoire de cuisine inférieure à trois tiroirs 30\" x 34.5\" Collection Zenito",
                summary: "Armoire de cuisine basse à 3 tiroirs, blancs mat, style shaker, caisson mélamine et façade MDF.",
                material: "mélamine / MDF",
                dominantColor: "blanc",
                finish: "mat",
                style: "shaker",
                mountingStyle: "au sol",
                keyAttributes: ["3 tiroirs", "30 po", "fermeture lente", "prêt à assembler"],
                searchKeywords: ["armoire cuisine", "base tiroirs", "shaker blanc", "mélamine MDF"]
            })
        },
        tags: ["armoire cuisine", "base", "tiroirs", "shaker blanc", "melamine mdf"]
    }),
    createSeed({
        key: "kitchen-cabinet-baindepot-base-evier-farmhouse",
        supplierName: "Bain Dépôt",
        supplierId: "bainDepot",
        href: "https://www.baindepot.com/armoire-de-cuisine-inferieure-36po-a-evier-de-cuisine-33po-farmhouse-kui-bhs3336-2-11.html",
        roomKind: "kitchen",
        targetElement: "Armoires",
        variantKeys: ["blanc", "base", "evier"],
        fetchStrategy: "bainDepotGraphql",
        urlKey: "armoire-de-cuisine-inferieure-36po-a-evier-de-cuisine-33po-farmhouse-kui-bhs3336-2-11",
        fallback: {
            title: "Armoire de cuisine inférieure 36\" pour évier de cuisine 33\" farmhouse",
            imageUrl: "https://www.baindepot.com/media/catalog/product/K/U/KUI_BHS3336_2_11_1e0e.jpg?quality=80&fit=bounds&height=&width=",
            price: 439,
            productReference: createComparableProductReference({
                category: "Armoires",
                title: "Armoire de cuisine inférieure 36\" pour évier farmhouse 33\"",
                summary: "Module bas blanc shaker pour évier farmhouse tablier, caisson mélamine.",
                material: "mélamine / MDF",
                dominantColor: "blanc",
                finish: "mat",
                style: "shaker",
                mountingStyle: "au sol",
                keyAttributes: ["évier farmhouse", "36 po", "shaker blanc"],
                searchKeywords: ["armoire evier", "farmhouse", "base cuisine", "shaker blanc"]
            })
        },
        tags: ["armoire cuisine", "base evier", "farmhouse", "shaker blanc"]
    }),
    createSeed({
        key: "kitchen-cabinet-baindepot-wall-2portes",
        supplierName: "Bain Dépôt",
        supplierId: "bainDepot",
        href: "https://www.baindepot.com/armoire-de-cuisine-murale-a-deux-portes-24po-x-30po-x-13po-kui-w2430-11.html",
        roomKind: "kitchen",
        targetElement: "Armoires",
        variantKeys: ["blanc", "shaker", "murale", "default"],
        fetchStrategy: "bainDepotGraphql",
        urlKey: "armoire-de-cuisine-murale-a-deux-portes-24po-x-30po-x-13po-kui-w2430-11",
        fallback: {
            title: "Armoire de cuisine murale à deux portes 24\" x 30\" x 13\" Collection Zenito",
            imageUrl: "https://www.baindepot.com/media/catalog/product/K/U/KUI_W2430_11_8e5b.jpg?quality=80&fit=bounds&height=&width=",
            price: 199,
            productReference: createComparableProductReference({
                category: "Armoires",
                title: "Armoire de cuisine murale à deux portes 24\" x 30\" x 13\"",
                summary: "Armoire murale blanche shaker à deux portes pour cuisine ouverte.",
                material: "mélamine / MDF",
                dominantColor: "blanc",
                finish: "mat",
                style: "shaker",
                mountingStyle: "murale",
                keyAttributes: ["2 portes", "24 x 30 po", "murale"],
                searchKeywords: ["armoire murale", "cuisine", "shaker blanc", "murale"]
            })
        },
        tags: ["armoire cuisine", "murale", "2 portes", "shaker blanc"]
    }),
    createSeed({
        key: "kitchen-cabinet-rona-base-shaker-white",
        supplierName: "RONA",
        supplierId: "rona",
        href: "https://www.rona.ca/fr/produit/armoire-de-cuisine-de-base-a-3-tiroirs-uberhaus-de-30-po-x-34-1-2-po-en-melamine-blanche-shaker-332011843",
        roomKind: "kitchen",
        targetElement: "Armoires",
        variantKeys: ["blanc", "shaker", "base", "default"],
        fallback: {
            title: "Armoire de cuisine de base à 3 tiroirs Uberhaus 30 po x 34½ po en mélamine blanche shaker",
            imageUrl: "https://cdn.rona.ca/webassets/images/332011843_FrontFacingImage_frCA_l.jpg",
            price: 0,
            productReference: createComparableProductReference({
                category: "Armoires",
                title: "Armoire de cuisine de base à 3 tiroirs Uberhaus 30 po mélamine blanche shaker",
                summary: "Armoire basse à 3 tiroirs en mélamine blanche de style shaker avec fermeture douce.",
                material: "mélamine",
                dominantColor: "blanc",
                finish: "mat",
                style: "shaker",
                mountingStyle: "au sol",
                keyAttributes: ["3 tiroirs", "30 po", "fermeture douce", "mélamine"],
                searchKeywords: ["armoire cuisine", "base", "shaker blanc", "melamine"]
            })
        },
        tags: ["armoire cuisine", "base", "shaker blanc", "rona"]
    }),
    createSeed({
        key: "kitchen-cabinet-rona-wall-shaker-white",
        supplierName: "RONA",
        supplierId: "rona",
        href: "https://www.rona.ca/fr/produit/armoire-de-cuisine-murale-1-porte-uberhaus-de-15-po-x-30-po-en-melamine-blanche-shaker-332011836",
        roomKind: "kitchen",
        targetElement: "Armoires",
        variantKeys: ["blanc", "shaker", "murale"],
        fallback: {
            title: "Armoire de cuisine murale 1 porte Uberhaus 15 po x 30 po en mélamine blanche shaker",
            imageUrl: "https://cdn.rona.ca/webassets/images/332011836_FrontFacingImage_frCA_l.jpg",
            price: 0,
            productReference: createComparableProductReference({
                category: "Armoires",
                title: "Armoire de cuisine murale 1 porte Uberhaus 15 po x 30 po mélamine blanche shaker",
                summary: "Armoire murale blanche shaker en mélamine, 1 porte avec fermeture douce.",
                material: "mélamine",
                dominantColor: "blanc",
                finish: "mat",
                style: "shaker",
                mountingStyle: "murale",
                keyAttributes: ["1 porte", "15 x 30 po", "murale"],
                searchKeywords: ["armoire murale", "cuisine", "shaker blanc", "melamine"]
            })
        },
        tags: ["armoire cuisine", "murale", "shaker blanc", "rona"]
    }),
    createSeed({
        key: "kitchen-cabinet-canac-base-shaker-white",
        supplierName: "Canac",
        supplierId: "canac",
        href: "https://www.canac.ca/canac/fr/2/p/armoire-de-cuisine-module-bas-2-portes-1-tiroir-blanc-shaker-36-po/84003004",
        roomKind: "kitchen",
        targetElement: "Armoires",
        variantKeys: ["blanc", "shaker", "base", "default"],
        fetchStrategy: "canacApi",
        apiCode: "84003004",
        fallback: {
            title: "Armoire de cuisine module bas 2 portes 1 tiroir blanc shaker 36 po",
            imageUrl: "https://res.cloudinary.com/canac-prod/image/upload/f_auto,q_auto/84003004_1",
            price: 0,
            productReference: createComparableProductReference({
                category: "Armoires",
                title: "Armoire de cuisine module bas 2 portes 1 tiroir 36 po blanc shaker",
                summary: "Module bas de cuisine shaker blanc avec 2 portes et 1 tiroir, 36 pouces.",
                material: "mélamine",
                dominantColor: "blanc",
                finish: "mat",
                style: "shaker",
                mountingStyle: "au sol",
                keyAttributes: ["2 portes", "1 tiroir", "36 po", "shaker"],
                searchKeywords: ["armoire cuisine", "base", "shaker blanc", "canac"]
            })
        },
        tags: ["armoire cuisine", "base", "shaker blanc", "canac"]
    }),
    createSeed({
        key: "kitchen-cabinet-canac-wall-shaker-white",
        supplierName: "Canac",
        supplierId: "canac",
        href: "https://www.canac.ca/canac/fr/2/p/armoire-de-cuisine-module-mural-2-portes-blanc-shaker-30-po/84003016",
        roomKind: "kitchen",
        targetElement: "Armoires",
        variantKeys: ["blanc", "shaker", "murale"],
        fetchStrategy: "canacApi",
        apiCode: "84003016",
        fallback: {
            title: "Armoire de cuisine module mural 2 portes blanc shaker 30 po",
            imageUrl: "https://res.cloudinary.com/canac-prod/image/upload/f_auto,q_auto/84003016_1",
            price: 0,
            productReference: createComparableProductReference({
                category: "Armoires",
                title: "Armoire de cuisine module mural 2 portes blanc shaker 30 po",
                summary: "Module mural shaker blanc 2 portes, 30 pouces pour rangement cuisine.",
                material: "mélamine",
                dominantColor: "blanc",
                finish: "mat",
                style: "shaker",
                mountingStyle: "murale",
                keyAttributes: ["2 portes", "30 po", "murale"],
                searchKeywords: ["armoire murale", "shaker blanc", "canac", "cuisine"]
            })
        },
        tags: ["armoire cuisine", "murale", "shaker blanc", "canac"]
    }),
    createSeed({
        key: "kitchen-cabinet-baindepot-pantry-white",
        supplierName: "Bain Dépôt",
        supplierId: "bainDepot",
        href: "https://www.baindepot.com/armoire-de-cuisine-garde-manger-a-deux-portes-24po-x-84po-x-24po-kui-t2484-11.html",
        roomKind: "kitchen",
        targetElement: "Armoires",
        variantKeys: ["blanc", "garde-manger"],
        fetchStrategy: "bainDepotGraphql",
        urlKey: "armoire-de-cuisine-garde-manger-a-deux-portes-24po-x-84po-x-24po-kui-t2484-11",
        fallback: {
            title: "Armoire de cuisine garde-manger à deux portes 24\" x 84\" x 24\" Collection Zenito",
            imageUrl: "https://www.baindepot.com/media/catalog/product/K/U/KUI_T2484_11_4a2c.jpg?quality=80&fit=bounds&height=&width=",
            price: 699,
            productReference: createComparableProductReference({
                category: "Armoires",
                title: "Armoire garde-manger 24\" x 84\" x 24\" blanche shaker",
                summary: "Garde-manger pleine hauteur 84 po, blanc mat, style shaker, mélamine/MDF.",
                material: "mélamine / MDF",
                dominantColor: "blanc",
                finish: "mat",
                style: "shaker",
                mountingStyle: "au sol",
                keyAttributes: ["garde-manger", "84 po", "2 portes"],
                searchKeywords: ["garde-manger", "armoire haute", "shaker blanc", "cuisine"]
            })
        },
        tags: ["armoire cuisine", "garde-manger", "shaker blanc", "haute"]
    }),

    // ── Kitchen: Évier ─────────────────────────────────────────────────
    createSeed({
        key: "kitchen-sink-baindepot-farmhouse-white",
        supplierName: "Bain Dépôt",
        supplierId: "bainDepot",
        href: "https://www.baindepot.com/evier-de-cuisine-a-tablier-frontal-reversible-en-ceramique-blanche-ksn.html?pid=10940",
        roomKind: "kitchen",
        targetElement: "Évier",
        variantKeys: ["farmhouse", "blanc", "default"],
        fetchStrategy: "bainDepotGraphql",
        urlKey: "evier-de-cuisine-a-tablier-frontal-reversible-en-ceramique-blanche-ksn",
        fallback: {
            title: "Évier de cuisine à tablier frontal réversible en argile réfractaire blanche 33 po x 18 po",
            imageUrl: "https://www.baindepot.com/media/catalog/product/K/S/KSN_3318_WH_3e4d.jpg?quality=80&fit=bounds&height=&width=",
            price: 369,
            productReference: createComparableProductReference({
                category: "Évier",
                title: "Évier de cuisine à tablier frontal en céramique blanche 33 po",
                summary: "Évier farmhouse réversible en argile réfractaire blanche, cuve simple, 33 pouces.",
                material: "argile réfractaire",
                dominantColor: "blanc",
                finish: "brillant",
                style: "farmhouse",
                shape: "rectangulaire",
                mountingStyle: "tablier frontal",
                keyAttributes: ["33 po", "réversible", "tablier frontal"],
                searchKeywords: ["évier farmhouse", "blanc", "tablier", "cuisine"]
            })
        },
        tags: ["evier", "farmhouse", "blanc", "cuisine"]
    }),
    createSeed({
        key: "kitchen-sink-baindepot-undermount-noir",
        supplierName: "Bain Dépôt",
        supplierId: "bainDepot",
        href: "https://www.baindepot.com/evier-de-cuisine-double-sur-plan-ou-sous-plan-30-x-20-kstd3020.html?pid=18067",
        roomKind: "kitchen",
        targetElement: "Évier",
        variantKeys: ["noir", "double"],
        fetchStrategy: "bainDepotGraphql",
        urlKey: "evier-de-cuisine-double-sur-plan-ou-sous-plan-30-x-20-kstd3020",
        fallback: {
            title: "Évier de cuisine sur plan à cuve double en acier inoxydable noir 30 po x 20 po",
            imageUrl: "https://www.baindepot.com/media/catalog/product/K/S/KSTD3020_QUARTZ_01_dcd0.jpg?quality=80&fit=bounds&height=&width=",
            price: 359,
            productReference: createComparableProductReference({
                category: "Évier",
                title: "Évier double inox noir 30 po x 20 po",
                summary: "Évier de cuisine double cuve noir en acier inoxydable, montage sur plan ou sous plan.",
                material: "acier inoxydable",
                dominantColor: "noir",
                finish: "mat",
                style: "contemporain",
                shape: "rectangulaire",
                mountingStyle: "sous plan",
                keyAttributes: ["double bac", "30 x 20 po", "noir"],
                searchKeywords: ["évier cuisine", "double", "noir", "inox"]
            })
        },
        tags: ["evier", "double", "noir", "inox", "cuisine"]
    }),
    createSeed({
        key: "kitchen-sink-rona-undermount-stainless",
        supplierName: "RONA",
        supplierId: "rona",
        href: "https://www.rona.ca/fr/produit/evier-de-cuisine-1-cuve-sous-plan-kindred-de-23-x-18-stainless-qsua1823-6n-00480169",
        roomKind: "kitchen",
        targetElement: "Évier",
        variantKeys: ["inox", "simple", "default"],
        fallback: {
            title: "Évier de cuisine 1 cuve sous plan Kindred 23 x 18 en acier inoxydable",
            imageUrl: "https://cdn.rona.ca/images/00480169_L.jpg",
            price: 0,
            productReference: createComparableProductReference({
                category: "Évier",
                title: "Évier cuisine sous plan 1 cuve Kindred acier inoxydable 23 x 18 po",
                summary: "Évier cuisine sous plan simple cuve en acier inoxydable robuste.",
                material: "acier inoxydable",
                dominantColor: "argent",
                finish: "brossé",
                style: "classique",
                shape: "rectangulaire",
                mountingStyle: "sous plan",
                keyAttributes: ["1 cuve", "23 x 18 po", "sous plan"],
                searchKeywords: ["évier cuisine", "sous plan", "inox", "simple cuve"]
            })
        },
        tags: ["evier", "sous plan", "inox", "rona"]
    }),
    createSeed({
        key: "kitchen-sink-canac-granite-composite-noir",
        supplierName: "Canac",
        supplierId: "canac",
        href: "https://www.canac.ca/canac/fr/2/p/evier-de-cuisine-a-1-cuve-en-granite-noir-24-po-x-18-po/22001735",
        roomKind: "kitchen",
        targetElement: "Évier",
        variantKeys: ["noir", "simple"],
        fetchStrategy: "canacApi",
        apiCode: "22001735",
        fallback: {
            title: "Évier de cuisine à 1 cuve en granite noir 24 po x 18 po",
            imageUrl: "https://res.cloudinary.com/canac-prod/image/upload/f_auto,q_auto/22001735_1",
            price: 0,
            productReference: createComparableProductReference({
                category: "Évier",
                title: "Évier granite noir 1 cuve 24 po x 18 po",
                summary: "Évier simple cuve en granite composite noir pour cuisine contemporaine.",
                material: "granite composite",
                dominantColor: "noir",
                finish: "mat",
                style: "moderne",
                shape: "rectangulaire",
                mountingStyle: "encastré",
                keyAttributes: ["1 cuve", "24 x 18 po", "granite"],
                searchKeywords: ["évier", "granite", "noir", "canac"]
            })
        },
        tags: ["evier", "granite", "noir", "canac"]
    }),

    // ── Kitchen: Robinetterie cuisine ──────────────────────────────────
    createSeed({
        key: "kitchen-faucet-rona-moen-pulldown-noir",
        supplierName: "RONA",
        supplierId: "rona",
        href: "https://www.rona.ca/fr/produit/robinet-de-cuisine-a-bec-retractable-moen-adler-noir-mat-87233bl-15025725",
        roomKind: "kitchen",
        targetElement: "Robinetterie",
        variantKeys: ["noir", "default"],
        fallback: {
            title: "Robinet de cuisine à bec rétractable MOEN Adler noir mat",
            imageUrl: "https://cdn.rona.ca/images/15025725_L.jpg",
            price: 0,
            productReference: createComparableProductReference({
                category: "Robinetterie",
                title: "Robinet de cuisine à bec rétractable MOEN Adler noir mat",
                summary: "Robinet de cuisine noir mat avec douchette rétractable et style contemporain.",
                material: "métal",
                dominantColor: "noir",
                finish: "mat",
                style: "contemporain",
                mountingStyle: "monotrou",
                keyAttributes: ["bec retractable", "noir mat", "douchette"],
                searchKeywords: ["robinet cuisine", "noir mat", "retractable", "pull down"]
            })
        },
        tags: ["robinet cuisine", "noir mat", "retractable", "rona"]
    }),
    createSeed({
        key: "kitchen-faucet-canac-pulldown-noir",
        supplierName: "Canac",
        supplierId: "canac",
        href: "https://www.canac.ca/canac/fr/2/p/robinet-de-cuisine-avec-douchette-retractable-noir-mat/3082011",
        roomKind: "kitchen",
        targetElement: "Robinetterie",
        variantKeys: ["noir", "default"],
        fetchStrategy: "canacApi",
        apiCode: "3082011",
        fallback: {
            title: "Robinet de cuisine avec douchette rétractable noir mat",
            imageUrl: "https://res.cloudinary.com/canac-prod/image/upload/f_auto,q_auto/3082011_1",
            price: 0,
            productReference: createComparableProductReference({
                category: "Robinetterie",
                title: "Robinet de cuisine avec douchette rétractable noir mat",
                summary: "Robinet de cuisine noir mat avec douchette extractible.",
                material: "métal",
                dominantColor: "noir",
                finish: "mat",
                style: "moderne",
                mountingStyle: "monotrou",
                keyAttributes: ["douchette retractable", "noir mat"],
                searchKeywords: ["robinet cuisine", "noir mat", "douchette", "canac"]
            })
        },
        tags: ["robinet cuisine", "noir mat", "douchette", "canac"]
    }),
    createSeed({
        key: "kitchen-faucet-baindepot-pulldown-noir",
        supplierName: "Bain Dépôt",
        supplierId: "bainDepot",
        href: "https://www.baindepot.com/robinet-de-cuisine-avec-douchette-retractable-kfpd1080.html?pid=17847",
        roomKind: "kitchen",
        targetElement: "Robinetterie",
        variantKeys: ["noir", "default"],
        fetchStrategy: "bainDepotGraphql",
        urlKey: "robinet-de-cuisine-avec-douchette-retractable-kfpd1080",
        fallback: {
            title: "Robinet de cuisine avec douchette rétractable noir mat",
            imageUrl: "https://www.baindepot.com/media/catalog/product/K/F/KFPD1080_BK_01_baac.jpg?quality=80&fit=bounds&height=&width=",
            price: 179,
            productReference: createComparableProductReference({
                category: "Robinetterie",
                title: "Robinet de cuisine avec douchette rétractable noir mat",
                summary: "Robinet cuisine contemporain noir mat avec douchette et jet double.",
                material: "métal",
                dominantColor: "noir",
                finish: "mat",
                style: "contemporain",
                mountingStyle: "monotrou",
                keyAttributes: ["douchette retractable", "noir mat", "jet double"],
                searchKeywords: ["robinet cuisine", "noir mat", "douchette", "bain depot"]
            })
        },
        tags: ["robinet cuisine", "noir mat", "douchette", "bain depot"]
    }),

    // ── Kitchen: Hotte ─────────────────────────────────────────────────
    createSeed({
        key: "kitchen-hood-rona-undercabinet-stainless",
        supplierName: "RONA",
        supplierId: "rona",
        href: "https://www.rona.ca/fr/produit/hotte-de-cuisiniere-30-po-uberhaus-sous-armoire-en-acier-inoxydable-prise-dair-ascendante-21007649",
        roomKind: "kitchen",
        targetElement: "Hotte",
        variantKeys: ["sous-armoire", "default"],
        fallback: {
            title: "Hotte de cuisinière 30 po Uberhaus sous-armoire en acier inoxydable",
            imageUrl: "https://cdn.rona.ca/images/21007649_L.jpg",
            price: 0,
            productReference: createComparableProductReference({
                category: "Hotte",
                title: "Hotte 30 po Uberhaus sous-armoire acier inoxydable",
                summary: "Hotte sous-armoire en acier inoxydable 30 pouces pour cuisine standard.",
                material: "acier inoxydable",
                dominantColor: "argent",
                finish: "brossé",
                style: "classique",
                mountingStyle: "sous-armoire",
                keyAttributes: ["30 po", "sous-armoire", "inox"],
                searchKeywords: ["hotte cuisine", "sous armoire", "inox", "30 po"]
            })
        },
        tags: ["hotte", "sous armoire", "inox", "rona"]
    }),
    createSeed({
        key: "kitchen-hood-canac-chimney-stainless",
        supplierName: "Canac",
        supplierId: "canac",
        href: "https://www.canac.ca/canac/fr/2/p/hotte-de-cuisine-murale-en-acier-inoxydable-30-po/61002050",
        roomKind: "kitchen",
        targetElement: "Hotte",
        variantKeys: ["murale", "default"],
        fetchStrategy: "canacApi",
        apiCode: "61002050",
        fallback: {
            title: "Hotte de cuisine murale en acier inoxydable 30 po",
            imageUrl: "https://res.cloudinary.com/canac-prod/image/upload/f_auto,q_auto/61002050_1",
            price: 0,
            productReference: createComparableProductReference({
                category: "Hotte",
                title: "Hotte murale acier inoxydable 30 po",
                summary: "Hotte murale cheminée en acier inoxydable pour cuisine ouverte.",
                material: "acier inoxydable",
                dominantColor: "argent",
                finish: "brossé",
                style: "contemporain",
                mountingStyle: "murale",
                keyAttributes: ["30 po", "cheminée", "murale"],
                searchKeywords: ["hotte cuisine", "murale", "cheminee", "inox"]
            })
        },
        tags: ["hotte", "murale", "cheminee", "inox", "canac"]
    }),
    createSeed({
        key: "kitchen-hood-rona-chimney-black",
        supplierName: "RONA",
        supplierId: "rona",
        href: "https://www.rona.ca/fr/produit/hotte-de-cuisine-murale-gef-de-30-po-noire-prise-d-air-ascendante-330693816",
        roomKind: "kitchen",
        targetElement: "Hotte",
        variantKeys: ["murale", "noir"],
        fallback: {
            title: "Hotte de cuisine murale GEF de 30 po noire prise d'air ascendante",
            imageUrl: "https://cdn.rona.ca/webassets/images/330693816_FrontFacingImage_frCA_l.jpg",
            price: 0,
            productReference: createComparableProductReference({
                category: "Hotte",
                title: "Hotte murale GEF noir 30 po",
                summary: "Hotte murale noire cheminée 30 po au style contemporain.",
                material: "acier",
                dominantColor: "noir",
                finish: "mat",
                style: "contemporain",
                mountingStyle: "murale",
                keyAttributes: ["30 po", "cheminée", "noire"],
                searchKeywords: ["hotte cuisine", "murale", "noire", "cheminee"]
            })
        },
        tags: ["hotte", "murale", "noir", "cheminee", "rona"]
    }),

    // ── Kitchen: Poignées ──────────────────────────────────────────────
    createSeed({
        key: "kitchen-handle-baindepot-bar-black",
        supplierName: "Bain Dépôt",
        supplierId: "bainDepot",
        href: "https://www.baindepot.com/poignee-en-t-noire-pour-armoires-de-cuisine.html",
        roomKind: "kitchen",
        targetElement: "Poignées",
        variantKeys: ["noir", "bar", "default"],
        fetchStrategy: "bainDepotGraphql",
        urlKey: "poignee-en-t-noire-pour-armoires-de-cuisine",
        fallback: {
            title: "Poignée en T noire pour armoires de cuisine",
            imageUrl: "https://www.baindepot.com/media/catalog/product/T/B/TBH_128_BK_a88b.jpg?quality=80&fit=bounds&height=&width=",
            price: 5,
            productReference: createComparableProductReference({
                category: "Poignées",
                title: "Poignée en T noire pour armoires de cuisine",
                summary: "Poignée de type barre en T noire mat pour armoire ou tiroir de cuisine.",
                material: "acier",
                dominantColor: "noir",
                finish: "mat",
                style: "contemporain",
                keyAttributes: ["barre en T", "noire", "armoire cuisine"],
                searchKeywords: ["poignee armoire", "noir mat", "barre", "cuisine"]
            })
        },
        tags: ["poignee", "noir", "barre", "bain depot"]
    }),
    createSeed({
        key: "kitchen-handle-rona-bar-brushednickel",
        supplierName: "RONA",
        supplierId: "rona",
        href: "https://www.rona.ca/fr/produit/poignee-pour-armoire-en-forme-de-barre-richelieu-de-7-9-16-po-en-nickel-brosse-bp205192195-65099141",
        roomKind: "kitchen",
        targetElement: "Poignées",
        variantKeys: ["nickel", "bar", "default"],
        fallback: {
            title: "Poignée pour armoire en forme de barre Richelieu, nickel brossé 7 9/16 po",
            imageUrl: "https://cdn.rona.ca/images/65099141_L.jpg",
            price: 0,
            productReference: createComparableProductReference({
                category: "Poignées",
                title: "Poignée barre Richelieu nickel brossé 7 9/16 po",
                summary: "Poignée barre en nickel brossé pour armoire et tiroir de cuisine.",
                material: "métal",
                dominantColor: "nickel",
                finish: "brossé",
                style: "classique",
                keyAttributes: ["barre", "nickel brossé", "7 9/16 po"],
                searchKeywords: ["poignee armoire", "nickel brosse", "barre", "cuisine"]
            })
        },
        tags: ["poignee", "nickel", "barre", "rona"]
    }),
    createSeed({
        key: "kitchen-handle-canac-bar-black",
        supplierName: "Canac",
        supplierId: "canac",
        href: "https://www.canac.ca/canac/fr/2/p/poignee-en-barre-pour-armoire-de-cuisine-noire-7-9-16-po/55004067",
        roomKind: "kitchen",
        targetElement: "Poignées",
        variantKeys: ["noir", "bar", "default"],
        fetchStrategy: "canacApi",
        apiCode: "55004067",
        fallback: {
            title: "Poignée en barre pour armoire de cuisine noire 7 9/16 po",
            imageUrl: "https://res.cloudinary.com/canac-prod/image/upload/f_auto,q_auto/55004067_1",
            price: 0,
            productReference: createComparableProductReference({
                category: "Poignées",
                title: "Poignée barre noire armoire cuisine 7 9/16 po",
                summary: "Poignée noire en barre pour armoire et tiroir de cuisine.",
                material: "acier",
                dominantColor: "noir",
                finish: "mat",
                style: "contemporain",
                keyAttributes: ["barre", "noire", "7 9/16 po"],
                searchKeywords: ["poignee armoire", "noire", "barre", "canac"]
            })
        },
        tags: ["poignee", "noir", "barre", "canac"]
    }),

    // ── Kitchen: Comptoirs ─────────────────────────────────────────────
    createSeed({
        key: "kitchen-countertop-rona-laminate-white",
        supplierName: "RONA",
        supplierId: "rona",
        href: "https://www.rona.ca/fr/produit/comptoir-de-cuisine-uberhaus-en-stratifie-blanc-6-pi-avec-rebord-arrondi-72-x-25-1-2-x-1-1-2-po-21008115",
        roomKind: "kitchen",
        targetElement: "Comptoirs",
        variantKeys: ["stratifié", "blanc", "default"],
        fallback: {
            title: "Comptoir de cuisine Uberhaus en stratifié blanc 6 pi avec rebord arrondi",
            imageUrl: "https://cdn.rona.ca/images/21008115_L.jpg",
            price: 0,
            productReference: createComparableProductReference({
                category: "Comptoirs",
                title: "Comptoir stratifié blanc 6 pi",
                summary: "Comptoir de cuisine en stratifié blanc avec rebord arrondi, 6 pieds.",
                material: "stratifié",
                dominantColor: "blanc",
                finish: "mat",
                style: "classique",
                keyAttributes: ["72 po", "stratifié", "rebord arrondi"],
                searchKeywords: ["comptoir cuisine", "stratifie", "blanc", "6 pi"]
            })
        },
        tags: ["comptoir", "stratifie", "blanc", "rona"]
    }),
    createSeed({
        key: "kitchen-countertop-canac-laminate-marble",
        supplierName: "Canac",
        supplierId: "canac",
        href: "https://www.canac.ca/canac/fr/2/p/comptoir-de-cuisine-en-stratifie-marbre-de-carrare-6-pi/84004003",
        roomKind: "kitchen",
        targetElement: "Comptoirs",
        variantKeys: ["stratifié", "marbre", "default"],
        fetchStrategy: "canacApi",
        apiCode: "84004003",
        fallback: {
            title: "Comptoir de cuisine en stratifié marbre de Carrare 6 pi",
            imageUrl: "https://res.cloudinary.com/canac-prod/image/upload/f_auto,q_auto/84004003_1",
            price: 0,
            productReference: createComparableProductReference({
                category: "Comptoirs",
                title: "Comptoir stratifié marbre de Carrare 6 pi",
                summary: "Comptoir de cuisine en stratifié à motif marbre de Carrare, 6 pieds.",
                material: "stratifié",
                dominantColor: "blanc",
                finish: "brillant",
                style: "classique",
                pattern: "marbre",
                keyAttributes: ["72 po", "stratifié", "marbre carrare"],
                searchKeywords: ["comptoir cuisine", "stratifie", "marbre", "canac"]
            })
        },
        tags: ["comptoir", "stratifie", "marbre", "canac"]
    }),
    createSeed({
        key: "kitchen-countertop-rona-butcherblock-acacia",
        supplierName: "RONA",
        supplierId: "rona",
        href: "https://www.rona.ca/fr/produit/comptoir-de-cuisine-uberhaus-en-bois-dacacia-6-pi-72-x-25-1-2-x-1-1-2-po-brun-330074700",
        roomKind: "kitchen",
        targetElement: "Comptoirs",
        variantKeys: ["bois", "default"],
        fallback: {
            title: "Comptoir de cuisine Uberhaus en bois d'acacia 6 pi brun",
            imageUrl: "https://cdn.rona.ca/webassets/images/330074700_FrontFacingImage_frCA_l.jpg",
            price: 0,
            productReference: createComparableProductReference({
                category: "Comptoirs",
                title: "Comptoir bois d'acacia 6 pi brun",
                summary: "Comptoir de cuisine en bois massif d'acacia, bloc de boucher, 6 pieds.",
                material: "bois",
                dominantColor: "brun",
                finish: "naturel",
                style: "chaleureux",
                keyAttributes: ["72 po", "bois acacia", "bloc boucher"],
                searchKeywords: ["comptoir cuisine", "bois", "acacia", "bloc boucher"]
            })
        },
        tags: ["comptoir", "bois", "acacia", "rona"]
    }),

    // ── Bathroom: Meuble lavabo ────────────────────────────────────────
    createSeed({
        key: "bathroom-vanity-rona-30-white",
        supplierName: "RONA",
        supplierId: "rona",
        href: "https://www.rona.ca/fr/produit/meuble-lavabo-simple-uberhaus-de-30-po-avec-comptoir-en-ceramique-blanche-332018398",
        roomKind: "bathroom",
        targetElement: "Meuble lavabo",
        variantKeys: ["simple", "blanc", "default"],
        fallback: {
            title: "Meuble-lavabo simple Uberhaus de 30 po avec comptoir en céramique blanche",
            imageUrl: "https://cdn.rona.ca/webassets/images/332018398_FrontFacingImage_frCA_l.jpg",
            price: 0,
            productReference: createComparableProductReference({
                category: "Meuble lavabo",
                title: "Meuble-lavabo simple 30 po blanc Uberhaus avec comptoir céramique",
                summary: "Vanité simple lavabo 30 pouces en blanc avec comptoir céramique intégré.",
                material: "mélamine",
                dominantColor: "blanc",
                finish: "mat",
                style: "contemporain",
                mountingStyle: "au sol",
                keyAttributes: ["30 po", "comptoir inclus", "simple lavabo"],
                searchKeywords: ["vanite", "meuble lavabo", "blanc", "30 po"]
            })
        },
        tags: ["vanite", "meuble lavabo", "blanc", "rona"]
    }),
    createSeed({
        key: "bathroom-vanity-rona-48-floating-grey",
        supplierName: "RONA",
        supplierId: "rona",
        href: "https://www.rona.ca/fr/produit/meuble-lavabo-flottant-gef-rosalie-de-48-po-avec-comptoir-en-quartz-gris-332104437",
        roomKind: "bathroom",
        targetElement: "Meuble lavabo",
        variantKeys: ["simple", "gris", "flottante"],
        fallback: {
            title: "Meuble-lavabo flottant GEF Rosalie de 48 po avec comptoir en quartz gris",
            imageUrl: "https://cdn.rona.ca/webassets/images/332104437_FrontFacingImage_frCA_l.jpg",
            price: 0,
            productReference: createComparableProductReference({
                category: "Meuble lavabo",
                title: "Meuble-lavabo flottant 48 po avec comptoir quartz gris",
                summary: "Vanité flottante grise 48 po avec comptoir intégré en quartz.",
                material: "mélamine",
                dominantColor: "gris",
                finish: "mat",
                style: "contemporain",
                mountingStyle: "flottante",
                keyAttributes: ["48 po", "flottante", "quartz"],
                searchKeywords: ["vanite flottante", "gris", "quartz", "48 po"]
            })
        },
        tags: ["vanite", "flottante", "gris", "quartz", "rona"]
    }),
    createSeed({
        key: "bathroom-vanity-canac-30-white",
        supplierName: "Canac",
        supplierId: "canac",
        href: "https://www.canac.ca/canac/fr/2/p/meuble-lavabo-blanc-30-po-avec-dessus-en-ceramique/33005205",
        roomKind: "bathroom",
        targetElement: "Meuble lavabo",
        variantKeys: ["simple", "blanc", "default"],
        fetchStrategy: "canacApi",
        apiCode: "33005205",
        fallback: {
            title: "Meuble-lavabo blanc 30 po avec dessus en céramique",
            imageUrl: "https://res.cloudinary.com/canac-prod/image/upload/f_auto,q_auto/33005205_1",
            price: 0,
            productReference: createComparableProductReference({
                category: "Meuble lavabo",
                title: "Meuble-lavabo blanc 30 po avec dessus céramique",
                summary: "Vanité simple 30 po blanche avec comptoir céramique et lavabo intégré.",
                material: "mélamine",
                dominantColor: "blanc",
                finish: "mat",
                style: "classique",
                mountingStyle: "au sol",
                keyAttributes: ["30 po", "comptoir ceramique", "simple lavabo"],
                searchKeywords: ["meuble lavabo", "blanc", "30 po", "canac"]
            })
        },
        tags: ["vanite", "meuble lavabo", "blanc", "canac"]
    }),
    createSeed({
        key: "bathroom-vanity-canac-48-noir",
        supplierName: "Canac",
        supplierId: "canac",
        href: "https://www.canac.ca/canac/fr/2/p/meuble-lavabo-flottant-noir-mat-48-po-avec-dessus-en-ceramique/33005283",
        roomKind: "bathroom",
        targetElement: "Meuble lavabo",
        variantKeys: ["simple", "noir", "flottante"],
        fetchStrategy: "canacApi",
        apiCode: "33005283",
        fallback: {
            title: "Meuble-lavabo flottant noir mat 48 po avec dessus en céramique",
            imageUrl: "https://res.cloudinary.com/canac-prod/image/upload/f_auto,q_auto/33005283_1",
            price: 0,
            productReference: createComparableProductReference({
                category: "Meuble lavabo",
                title: "Meuble-lavabo flottant noir mat 48 po",
                summary: "Vanité flottante noire 48 po avec comptoir céramique.",
                material: "mélamine",
                dominantColor: "noir",
                finish: "mat",
                style: "contemporain",
                mountingStyle: "flottante",
                keyAttributes: ["48 po", "flottante", "noir mat"],
                searchKeywords: ["meuble lavabo", "noir", "flottante", "canac"]
            })
        },
        tags: ["vanite", "flottante", "noir", "canac"]
    }),
    createSeed({
        key: "bathroom-vanity-baindepot-30-noir-raven",
        supplierName: "Bain Dépôt",
        supplierId: "bainDepot",
        href: "https://www.baindepot.com/ensemble-meuble-lavabo-collection-raven.html?pid=27433",
        roomKind: "bathroom",
        targetElement: "Meuble lavabo",
        variantKeys: ["simple", "noir", "default"],
        fetchStrategy: "bainDepotGraphql",
        urlKey: "ensemble-meuble-lavabo-collection-raven",
        fallback: {
            title: "Vanité murale 30 po fini noir mat - Collection Raven",
            imageUrl: "https://www.baindepot.com/media/catalog/product/R/A/RAVEN_30_DD_BK_01_fe7e.jpg?quality=80&fit=bounds&height=&width=",
            price: 349,
            productReference: createComparableProductReference({
                category: "Meuble lavabo",
                title: "Vanité murale 30 po noir mat Collection Raven",
                summary: "Meuble-lavabo mural noir mat 30 po au style minimaliste et contemporain.",
                material: "mélamine",
                dominantColor: "noir",
                finish: "mat",
                style: "contemporain",
                mountingStyle: "murale",
                keyAttributes: ["30 po", "murale", "noir mat"],
                searchKeywords: ["vanite murale", "noir mat", "30 po", "bain depot"]
            })
        },
        tags: ["vanite", "murale", "noir mat", "bain depot"]
    }),
    createSeed({
        key: "bathroom-vanity-baindepot-60-bois-arden",
        supplierName: "Bain Dépôt",
        supplierId: "bainDepot",
        href: "https://www.baindepot.com/meuble-lavabo-collection-arden.html?pid=26452",
        roomKind: "bathroom",
        targetElement: "Meuble lavabo",
        variantKeys: ["double", "bois"],
        fetchStrategy: "bainDepotGraphql",
        urlKey: "meuble-lavabo-collection-arden",
        fallback: {
            title: "Vanité murale 60 po effet bois pâle 4 portes - Collection Arden",
            imageUrl: "https://www.baindepot.com/media/catalog/product/A/R/ARDEN_60_DD_OAK_01_a18e.jpg?quality=80&fit=bounds&height=&width=",
            price: 339,
            productReference: createComparableProductReference({
                category: "Meuble lavabo",
                title: "Vanité murale 60 po effet bois pâle Collection Arden",
                summary: "Meuble-lavabo double 60 po avec fini effet bois chêne pâle, 4 portes.",
                material: "mélamine",
                dominantColor: "bois",
                finish: "mat",
                style: "scandinave",
                mountingStyle: "murale",
                keyAttributes: ["60 po", "double lavabo", "effet bois"],
                searchKeywords: ["vanite double", "bois", "60 po", "bain depot"]
            })
        },
        tags: ["vanite", "double", "bois", "60 po", "bain depot"]
    }),

    // ── Bathroom: Robinetterie ─────────────────────────────────────────
    createSeed({
        key: "bathroom-faucet-rona-rinza-black",
        supplierName: "RONA",
        supplierId: "rona",
        href: "https://www.rona.ca/fr/produit/robinet-mitigeur-de-lavabo-rinza-par-moen-noir-mat-montage-comptoir-homologue-watersense-84627bl-15025766",
        roomKind: "bathroom",
        targetElement: "Robinetterie",
        variantKeys: ["noir", "default"],
        fallback: {
            title: "Robinet mitigeur de lavabo Rinza par MOEN noir mat",
            imageUrl: "https://cdn.rona.ca/images/15025766_L.jpg",
            price: 0,
            productReference: createComparableProductReference({
                category: "Robinetterie",
                title: "Robinet mitigeur de lavabo Rinza par MOEN noir mat",
                summary: "Robinet de lavabo noir mat au profil contemporain pour comptoir.",
                material: "metal",
                dominantColor: "noir",
                finish: "mat",
                style: "contemporain",
                shape: "lineaire",
                mountingStyle: "monotrou",
                keyAttributes: ["WaterSense", "levier unique", "comptoir"],
                searchKeywords: ["robinet lavabo", "noir mat", "monotrou"]
            })
        },
        tags: ["lavabo", "bathroom faucet", "noir mat"]
    }),
    createSeed({
        key: "bathroom-faucet-canac-rinaldo-black",
        supplierName: "Canac",
        supplierId: "canac",
        href: "https://www.canac.ca/canac/fr/2/p/robinet-de-lavabo-1-poignee-rinaldo-noir/3051918",
        roomKind: "bathroom",
        targetElement: "Robinetterie",
        variantKeys: ["noir", "default"],
        fetchStrategy: "canacApi",
        apiCode: "3051918",
        fallback: {
            title: "Robinet de lavabo 1 poignée Rinaldo noir",
            imageUrl: "https://res.cloudinary.com/canac-prod/image/upload/f_auto,q_auto/3051918_1",
            price: 0,
            productReference: createComparableProductReference({
                category: "Robinetterie",
                title: "Robinet de lavabo 1 poignée Rinaldo noir",
                summary: "Robinet de lavabo noir à poignée unique et silhouette simple.",
                material: "metal",
                dominantColor: "noir",
                finish: "mat",
                style: "moderne",
                mountingStyle: "monotrou",
                keyAttributes: ["1 poignée", "lavabo", "noir"],
                searchKeywords: ["robinet lavabo", "poignee unique", "noir"]
            })
        },
        tags: ["lavabo", "noir", "monotrou"]
    }),
    createSeed({
        key: "bathroom-faucet-baindepot-black",
        supplierName: "Bain Dépôt",
        supplierId: "bainDepot",
        href: "https://www.baindepot.com/robinet-de-lavabo-monotrou-avec-bonde-f-4021-3.html?pid=17750",
        roomKind: "bathroom",
        targetElement: "Robinetterie",
        variantKeys: ["noir", "default"],
        fetchStrategy: "bainDepotGraphql",
        urlKey: "robinet-de-lavabo-monotrou-avec-bonde-f-4021-3",
        fallback: {
            title: "Robinet de lavabo monotrou avec bonde",
            imageUrl: "https://www.baindepot.com/media/catalog/product/F/_/F_4021_3BK_8cc4.jpg",
            price: 89,
            productReference: createComparableProductReference({
                category: "Robinetterie",
                title: "Robinet de lavabo monotrou avec bonde",
                summary: "Robinet de lavabo noir mat à levier unique avec bonde assortie.",
                material: "metal",
                dominantColor: "noir",
                finish: "mat",
                style: "contemporain",
                mountingStyle: "monotrou",
                keyAttributes: ["bonde incluse", "levier unique", "lavabo"],
                searchKeywords: ["robinet lavabo", "noir mat", "bonde"]
            })
        },
        tags: ["lavabo", "noir", "bain depot"]
    }),

    createSeed({
        key: "bathroom-mirror-rona-iso-round",
        supplierName: "RONA",
        supplierId: "rona",
        href: "https://www.rona.ca/fr/produit/miroir-de-salle-de-bains-rond-noir-mat-iso-par-moen-de-24-po-dn0792bl-15025893",
        roomKind: "bathroom",
        targetElement: "Miroir",
        variantKeys: ["default"],
        fallback: {
            title: "Miroir de salle de bains rond noir mat Iso par MOEN de 24 po",
            imageUrl: "https://cdn.rona.ca/images/15025893_L.jpg",
            price: 0,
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
        },
        tags: ["miroir", "rond", "cadre noir"]
    }),
    createSeed({
        key: "bathroom-mirror-rona-ori-led",
        supplierName: "RONA",
        supplierId: "rona",
        href: "https://www.rona.ca/fr/produit/miroir-de-salle-de-bain-gef-ori-ovale-a-del-de-24-x-40-po-avec-cadre-noir-mbovled24mir-332104417",
        roomKind: "bathroom",
        targetElement: "Miroir",
        variantKeys: ["led"],
        fallback: {
            title: "Miroir de salle de bain GEF Ori ovale à DEL de 24 x 40 po avec cadre noir",
            imageUrl: "https://cdn.rona.ca/webassets/images/332104417_FrontFacingImage_frCA_l.jpg",
            price: 0,
            productReference: createComparableProductReference({
                category: "Miroir",
                title: "Miroir de salle de bain GEF Ori ovale à DEL de 24 x 40 po avec cadre noir",
                summary: "Miroir ovale noir avec DEL intégré pour ambiance douce et contemporaine.",
                dominantColor: "noir",
                finish: "mat",
                style: "contemporain",
                shape: "ovale",
                keyAttributes: ["DEL integre", "24 x 40 po", "cadre noir"],
                searchKeywords: ["miroir DEL", "miroir ovale", "noir mat"]
            })
        },
        tags: ["miroir", "led", "ovale"]
    }),
    createSeed({
        key: "bathroom-mirror-canac-rect-black",
        supplierName: "Canac",
        supplierId: "canac",
        href: "https://www.canac.ca/canac/fr/p/miroir-rectangulaire-avec-cadre-en-aluminium-noir-17-po-x-53-po/11003027/",
        roomKind: "bathroom",
        targetElement: "Miroir",
        variantKeys: ["default", "led"],
        fetchStrategy: "canacApi",
        apiCode: "11003027",
        fallback: {
            title: "Miroir rectangulaire avec cadre en aluminium noir 17 po x 53 po",
            imageUrl: "https://res.cloudinary.com/canac-prod/image/upload/f_auto,q_auto/11003027_1",
            price: 0,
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
        },
        tags: ["miroir", "rectangulaire", "cadre noir"]
    }),

    createSeed({
        key: "bathroom-shower-rona-cormor-walkin",
        supplierName: "RONA",
        supplierId: "rona",
        href: "https://www.rona.ca/fr/produit/porte-de-douche-coulissante-encadree-cormor-de-streamline-36-x-74-po-quincaillerie-noir-mat-et-verre-transparent-332086903",
        roomKind: "bathroom",
        targetElement: "Douche",
        variantKeys: ["walkIn"],
        fallback: {
            title: "Porte de douche coulissante encadrée Cormor 36 x 74 po quincaillerie noir mat",
            imageUrl: "https://cdn.rona.ca/webassets/images/332086903_FrontFacingImage_frCA_l.jpg",
            price: 0,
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
        },
        tags: ["walk-in", "porte douche", "noir mat"]
    }),
    createSeed({
        key: "bathroom-shower-canac-alaska-walkin",
        supplierName: "Canac",
        supplierId: "canac",
        href: "https://www.canac.ca/canac/fr/2/p/porte-de-douche-coulissante-alaska-finition-ronde-noire-48-po/KD3267",
        roomKind: "bathroom",
        targetElement: "Douche",
        variantKeys: ["walkIn"],
        fetchStrategy: "canacApi",
        apiCode: "KD3267",
        fallback: {
            title: "Porte de douche coulissante Alaska finition ronde noire 48 po",
            imageUrl: "https://res.cloudinary.com/canac-prod/image/upload/f_auto,q_auto/KD3267_1",
            price: 0,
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
        },
        tags: ["walk-in", "coulissante", "verre clair"]
    }),
    createSeed({
        key: "bathroom-shower-baindepot-eliseo-walkin",
        supplierName: "Bain Dépôt",
        supplierId: "bainDepot",
        href: "https://www.baindepot.com/douche-a-panneaux-fixes-48-dw-48fbk.html",
        roomKind: "bathroom",
        targetElement: "Douche",
        variantKeys: ["walkIn"],
        fetchStrategy: "bainDepotGraphql",
        urlKey: "douche-a-panneaux-fixes-48-dw-48fbk",
        fallback: {
            title: "Douche à panneau fixe 48 po ELISEO",
            imageUrl: "https://www.baindepot.com/media/catalog/product/D/W/DW_48FBK_3b89.jpg",
            price: 659,
            productReference: createComparableProductReference({
                category: "Douche",
                title: "Douche à panneau fixe 48 po ELISEO",
                summary: "Panneau de douche walk-in noir avec vitrage clair et style moderne.",
                material: "verre",
                dominantColor: "noir",
                finish: "mat",
                style: "contemporain",
                shape: "rectangulaire",
                mountingStyle: "walk-in",
                keyAttributes: ["48 po", "panneau fixe", "profil noir"],
                searchKeywords: ["walk-in", "panneau fixe", "noir mat"]
            })
        },
        tags: ["walk-in", "panneau fixe", "bain depot"]
    }),
    createSeed({
        key: "bathroom-shower-rona-lyla-alcove",
        supplierName: "RONA",
        supplierId: "rona",
        href: "https://www.rona.ca/fr/produit/porte-de-douche-a-pivot-gef-lyla-avec-panneau-lateral-noir-mat-42-x-79-po-avec-panneau-de-34-po-ldp42mbsd34sp-332104395",
        roomKind: "bathroom",
        targetElement: "Douche",
        variantKeys: ["alcove"],
        fallback: {
            title: "Porte de douche à pivot Lyla avec panneau latéral noir mat 42 x 79 po",
            imageUrl: "https://cdn.rona.ca/webassets/images/332104395_FrontFacingImage_frCA_l.jpg",
            price: 0,
            productReference: createComparableProductReference({
                category: "Douche",
                title: "Porte de douche à pivot Lyla avec panneau latéral noir mat 42 x 79 po",
                summary: "Ensemble douche alcôve pivot avec verre clair et cadre noir mat.",
                material: "verre",
                dominantColor: "noir",
                finish: "mat",
                style: "contemporain",
                shape: "rectangulaire",
                mountingStyle: "pivotante",
                keyAttributes: ["alcove", "panneau lateral", "verre clair"],
                searchKeywords: ["porte bain-douche", "pivotante", "noir mat"]
            })
        },
        tags: ["alcove", "pivotante", "verre clair"]
    }),
    createSeed({
        key: "bathroom-shower-canac-alaska-alcove",
        supplierName: "Canac",
        supplierId: "canac",
        href: "https://www.canac.ca/canac/fr/2/p/porte-de-baignoire-douche-alaska-finition-carree-noire-60-po/KD3276",
        roomKind: "bathroom",
        targetElement: "Douche",
        variantKeys: ["alcove"],
        fetchStrategy: "canacApi",
        apiCode: "KD3276",
        fallback: {
            title: "Porte de baignoire-douche Alaska finition carrée noire 60 po",
            imageUrl: "https://res.cloudinary.com/canac-prod/image/upload/f_auto,q_auto/KD3276_1",
            price: 0,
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
                keyAttributes: ["bain-douche", "alcove", "60 po"],
                searchKeywords: ["porte bain-douche", "alcove", "noir mat"]
            })
        },
        tags: ["alcove", "bain-douche", "60 po"]
    }),
    createSeed({
        key: "bathroom-shower-baindepot-serra-alcove",
        supplierName: "Bain Dépôt",
        supplierId: "bainDepot",
        href: "https://www.baindepot.com/porte-de-douche-coulissante-dsl5560-sd.html?pid=26920",
        roomKind: "bathroom",
        targetElement: "Douche",
        variantKeys: ["alcove"],
        fetchStrategy: "bainDepotGraphql",
        urlKey: "porte-de-douche-coulissante-dsl5560-sd",
        fallback: {
            title: "Porte de douche coulissante 60 po",
            imageUrl: "https://www.baindepot.com/media/catalog/product/D/S/DSL5560BK_26b0.jpg",
            price: 489,
            productReference: createComparableProductReference({
                category: "Douche",
                title: "Porte de douche coulissante 60 po",
                summary: "Porte de douche coulissante noire pour bain-douche en alcôve.",
                material: "verre",
                dominantColor: "noir",
                finish: "mat",
                style: "moderne",
                shape: "rectangulaire",
                mountingStyle: "coulissante",
                keyAttributes: ["60 po", "alcove", "noir mat"],
                searchKeywords: ["porte douche", "alcove", "coulissante"]
            })
        },
        tags: ["alcove", "coulissante", "bain depot"]
    }),

    createSeed({
        key: "bathroom-bath-rona-freestanding-uberhaus",
        supplierName: "RONA",
        supplierId: "rona",
        href: "https://www.rona.ca/fr/produit/bain-autoportant-uberhaus-ovale-blanc-66-93-po-x-31-5-po-mv-023d-t-17855005",
        roomKind: "bathroom",
        targetElement: "Bain",
        variantKeys: ["freestanding"],
        fallback: {
            title: "Bain autoportant UBERHAUS ovale blanc 66,93 po x 31,5 po",
            imageUrl: "https://cdn.rona.ca/images/17855005_L.jpg",
            price: 0,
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
        },
        tags: ["bain autoportant", "ovale", "blanc"]
    }),
    createSeed({
        key: "bathroom-bath-canac-freestanding-tassili",
        supplierName: "Canac",
        supplierId: "canac",
        href: "https://www.canac.ca/canac/fr/2/p/baignoire-autoportante-eternite-59-116-po-x-31-12-po-tassili/33003614",
        roomKind: "bathroom",
        targetElement: "Bain",
        variantKeys: ["freestanding"],
        fetchStrategy: "canacApi",
        apiCode: "33003614",
        fallback: {
            title: "Baignoire autoportante Éternité 59 1/16 po x 31 1/2 po TASSILI",
            imageUrl: "https://res.cloudinary.com/canac-prod/image/upload/f_auto,q_auto/33003614_WH_A_BAIN_AUTOPORTAN__ETERNITE_1",
            price: 0,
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
        },
        tags: ["bain autoportant", "compact", "blanc"]
    }),
    createSeed({
        key: "bathroom-bath-baindepot-freestanding-sydney",
        supplierName: "Bain Dépôt",
        supplierId: "bainDepot",
        href: "https://www.baindepot.com/bain-autoportant-63-blanc-mat-sydney-bfs-759mwh.html",
        roomKind: "bathroom",
        targetElement: "Bain",
        variantKeys: ["freestanding"],
        fetchStrategy: "bainDepotGraphql",
        urlKey: "bain-autoportant-63-blanc-mat-sydney-bfs-759mwh",
        fallback: {
            title: "Bain autoportant 63\" blanc mat SYDNEY",
            imageUrl: "https://www.baindepot.com/media/catalog/product/B/F/BFS_759MWH_bc61.jpg",
            price: 0,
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
        },
        tags: ["bain autoportant", "blanc mat", "spa"]
    }),
    createSeed({
        key: "bathroom-bath-rona-alcove-bosca",
        supplierName: "RONA",
        supplierId: "rona",
        href: "https://www.rona.ca/fr/produit/baignoire-en-alcove-bosca-par-maax-de-60-po-x-32-po-en-acrylique-blanc-avec-drain-a-gauche-330756863",
        roomKind: "bathroom",
        targetElement: "Bain",
        variantKeys: ["alcove"],
        fallback: {
            title: "Baignoire en alcôve Bosca par MAAX de 60 po x 32 po en acrylique blanc",
            imageUrl: "https://cdn.rona.ca/webassets/images/330756863_MainImage_frCA_l.jpg",
            price: 0,
            productReference: createComparableProductReference({
                category: "Bain",
                title: "Baignoire en alcôve Bosca par MAAX de 60 po x 32 po en acrylique blanc",
                summary: "Baignoire blanche en alcôve pour bain-douche ou configuration encastrée.",
                material: "acrylique",
                dominantColor: "blanc",
                finish: "brillant",
                style: "contemporain",
                shape: "rectangulaire",
                mountingStyle: "alcove",
                keyAttributes: ["60 x 32 po", "drain gauche", "alcove"],
                searchKeywords: ["baignoire alcove", "blanche", "bain-douche"]
            })
        },
        tags: ["alcove", "bain-douche", "blanc"]
    }),
    createSeed({
        key: "bathroom-bath-canac-alcove-nord",
        supplierName: "Canac",
        supplierId: "canac",
        href: "https://www.canac.ca/canac/fr/2/p/baignoire-alcove-nord-drain-a-droite-60-po-x-30-po/33002969",
        roomKind: "bathroom",
        targetElement: "Bain",
        variantKeys: ["alcove"],
        fetchStrategy: "canacApi",
        apiCode: "33002969",
        fallback: {
            title: "Baignoire alcôve Nord drain à droite 60 po x 30 po",
            imageUrl: "https://res.cloudinary.com/canac-prod/image/upload/f_auto,q_auto/33002969_3",
            price: 0,
            productReference: createComparableProductReference({
                category: "Bain",
                title: "Baignoire alcôve Nord drain à droite 60 po x 30 po",
                summary: "Baignoire alcôve blanche compacte compatible bain-douche.",
                material: "acrylique",
                dominantColor: "blanc",
                finish: "brillant",
                style: "sobre",
                shape: "rectangulaire",
                mountingStyle: "alcove",
                keyAttributes: ["60 x 30 po", "drain à droite", "bain-douche"],
                searchKeywords: ["baignoire alcove", "bain-douche", "blanche"]
            })
        },
        tags: ["alcove", "bain-douche", "blanc"]
    }),
    createSeed({
        key: "bathroom-bath-baindepot-alcove-gordon",
        supplierName: "Bain Dépôt",
        supplierId: "bainDepot",
        href: "https://www.baindepot.com/bain-en-alcove-a-tablier-gordon-60po-x-30po-drain-a-droite-bap-2856r.html",
        roomKind: "bathroom",
        targetElement: "Bain",
        variantKeys: ["alcove"],
        fetchStrategy: "bainDepotGraphql",
        urlKey: "bain-en-alcove-a-tablier-gordon-60po-x-30po-drain-a-droite-bap-2856r",
        fallback: {
            title: "Bain en alcôve à tablier GORDON 60\" x 30\" x 16\" (drain à droite)",
            imageUrl: "https://www.baindepot.com/media/catalog/product/B/A/BAP_2856R_4f71.jpg",
            price: 0,
            productReference: createComparableProductReference({
                category: "Bain",
                title: "Bain en alcôve à tablier GORDON 60\" x 30\" x 16\" (drain à droite)",
                summary: "Bain blanc en alcôve avec tablier intégré pour configuration bain-douche.",
                material: "acrylique",
                dominantColor: "blanc",
                finish: "brillant",
                style: "classique",
                shape: "rectangulaire",
                mountingStyle: "alcove",
                keyAttributes: ["tablier integre", "60 po", "drain a droite"],
                searchKeywords: ["bain alcove", "bain-douche", "tablier"]
            })
        },
        tags: ["alcove", "tablier", "bain-douche"]
    }),

    createSeed({
        key: "bathroom-toilet-rona-reliant-standard",
        supplierName: "RONA",
        supplierId: "rona",
        href: "https://www.rona.ca/fr/produit/toilette-allongee-blanche-2-morceaux-reliant-damerican-standard-773ca101020-00535179",
        roomKind: "bathroom",
        targetElement: "Toilettes",
        variantKeys: ["standard", "default"],
        fallback: {
            title: "Toilette allongée blanche 2 morceaux Reliant d'American Standard",
            imageUrl: "https://cdn.rona.ca/images/00535179_L.jpg",
            price: 0,
            productReference: createComparableProductReference({
                category: "Toilettes",
                title: "Toilette allongée blanche 2 morceaux Reliant d'American Standard",
                summary: "Toilette blanche 2 morceaux à cuve allongée pour salle de bain classique.",
                material: "ceramique",
                dominantColor: "blanc",
                finish: "brillant",
                style: "classique",
                mountingStyle: "au sol",
                keyAttributes: ["2 morceaux", "cuve allongee", "blanc"],
                searchKeywords: ["toilette", "allongee", "blanche"]
            })
        },
        tags: ["toilette", "allongee", "2 morceaux"]
    }),
    createSeed({
        key: "bathroom-toilet-canac-stan-standard",
        supplierName: "Canac",
        supplierId: "canac",
        href: "https://www.canac.ca/canac/fr/2/p/toilette-2-pieces-a-double-chasse-blanche-stan-4-l-6-l/KT3453",
        roomKind: "bathroom",
        targetElement: "Toilettes",
        variantKeys: ["standard", "default"],
        fetchStrategy: "canacApi",
        apiCode: "KT3453",
        fallback: {
            title: "Toilette 2 pièces à double chasse blanche Stan 4 L/6 L",
            imageUrl: "https://res.cloudinary.com/canac-prod/image/upload/f_auto,q_auto/KT3453_1",
            price: 0,
            productReference: createComparableProductReference({
                category: "Toilettes",
                title: "Toilette 2 pièces à double chasse blanche Stan 4 L/6 L",
                summary: "Toilette blanche 2 pièces à double chasse pour salle de bain contemporaine.",
                material: "ceramique",
                dominantColor: "blanc",
                finish: "brillant",
                style: "contemporain",
                mountingStyle: "au sol",
                keyAttributes: ["double chasse", "2 pieces", "blanc"],
                searchKeywords: ["toilette", "double chasse", "blanche"]
            })
        },
        tags: ["toilette", "double chasse", "blanche"]
    }),
    createSeed({
        key: "bathroom-toilet-baindepot-ludo-standard",
        supplierName: "Bain Dépôt",
        supplierId: "bainDepot",
        href: "https://www.baindepot.com/toilette-monopiece-chasse-double-et-cuve-allongee-ludo-t0151.html?pid=26074",
        roomKind: "bathroom",
        targetElement: "Toilettes",
        variantKeys: ["standard", "default"],
        fetchStrategy: "bainDepotGraphql",
        urlKey: "toilette-monopiece-chasse-double-et-cuve-allongee-ludo-t0151",
        fallback: {
            title: "Toilette monopièce à chasse double et cuve allongée LUDO",
            imageUrl: "https://www.baindepot.com/media/catalog/product/T/D/TD0151_WH_01_f1d1.jpg",
            price: 199,
            productReference: createComparableProductReference({
                category: "Toilettes",
                title: "Toilette monopièce à chasse double et cuve allongée LUDO",
                summary: "Toilette monopièce blanche à cuve allongée avec silhouette moderne.",
                material: "ceramique",
                dominantColor: "blanc",
                finish: "brillant",
                style: "moderne",
                mountingStyle: "au sol",
                keyAttributes: ["monopiece", "double chasse", "cuve allongee"],
                searchKeywords: ["toilette monopiece", "blanche", "double chasse"]
            })
        },
        tags: ["toilette", "monopiece", "double chasse"]
    }),

    createSeed({
        key: "bathroom-sink-rona-luxomarbre-integrated",
        supplierName: "RONA",
        supplierId: "rona",
        href: "https://www.rona.ca/fr/produit/lavabo-de-salle-de-bain-integre-de-luxo-marbre-similimarbre-18-po-l-x-18-po-p-blanc-65595190",
        roomKind: "bathroom",
        targetElement: "Lavabo",
        variantKeys: ["default"],
        fallback: {
            title: "Lavabo de salle de bain intégré de Luxo Marbre, similimarbre, 18 po l. x 18 po p., blanc",
            imageUrl: "https://cdn.rona.ca/images/65595190_L.jpg",
            price: 0,
            productReference: createComparableProductReference({
                category: "Lavabo",
                title: "Lavabo de salle de bain intégré de Luxo Marbre, similimarbre, 18 po l. x 18 po p., blanc",
                summary: "Lavabo intégré blanc en similimarbre au dessin sobre et contemporain.",
                material: "similimarbre",
                dominantColor: "blanc",
                finish: "mat",
                style: "contemporain",
                shape: "carre",
                mountingStyle: "encastre",
                keyAttributes: ["18 po", "integre", "blanc"],
                searchKeywords: ["lavabo integre", "blanc", "similimarbre"]
            })
        },
        tags: ["lavabo", "integre", "blanc"]
    }),
    createSeed({
        key: "bathroom-sink-canac-ilda-porcelain",
        supplierName: "Canac",
        supplierId: "canac",
        href: "https://www.canac.ca/canac/fr/p/lavabo-carre-en-porcelaine-blanche-ilda-16-5-16-po-x-16-5-16-po/3031127",
        roomKind: "bathroom",
        targetElement: "Lavabo",
        variantKeys: ["default"],
        fetchStrategy: "canacApi",
        apiCode: "3031127",
        fallback: {
            title: "Lavabo carré en porcelaine blanche Ilda 16 5/16 po x 16 5/16 po TASSILI SUPRA",
            imageUrl: "https://res.cloudinary.com/canac-prod/image/upload/f_auto,q_auto/3031127_WH_B_LAVABO_BLANC_2",
            price: 0,
            productReference: createComparableProductReference({
                category: "Lavabo",
                title: "Lavabo carré en porcelaine blanche Ilda 16 5/16 po x 16 5/16 po TASSILI SUPRA",
                summary: "Lavabo carré blanc en porcelaine pour vanité contemporaine.",
                material: "porcelaine",
                dominantColor: "blanc",
                finish: "brillant",
                style: "moderne",
                shape: "carre",
                mountingStyle: "encastre",
                keyAttributes: ["carre", "porcelaine", "blanc"],
                searchKeywords: ["lavabo", "porcelaine", "blanc"]
            })
        },
        tags: ["lavabo", "porcelaine", "carre"]
    }),
    createSeed({
        key: "bathroom-sink-baindepot-vtsq19-top",
        supplierName: "Bain Dépôt",
        supplierId: "bainDepot",
        href: "https://www.baindepot.com/dessus-de-vanite-en-polymarbre-blanc-30po-vt-sq19-754.html",
        roomKind: "bathroom",
        targetElement: "Lavabo",
        variantKeys: ["default"],
        fetchStrategy: "bainDepotGraphql",
        urlKey: "dessus-de-vanite-en-polymarbre-blanc-30po-vt-sq19-754",
        fallback: {
            title: "Dessus de vanité 30\" en polymarbre blanc à lavabo rectangulaire pour vanité 30\" x 16\"",
            imageUrl: "https://www.baindepot.com/media/catalog/product/V/T/VT_SQ19_754_a9ac.jpg",
            price: 90,
            productReference: createComparableProductReference({
                category: "Lavabo",
                title: "Dessus de vanité 30\" en polymarbre blanc à lavabo rectangulaire pour vanité 30\" x 16\"",
                summary: "Dessus de vanité blanc en polymarbre avec lavabo rectangulaire intégré.",
                material: "polymarbre",
                dominantColor: "blanc",
                finish: "brillant",
                style: "sobre",
                shape: "rectangulaire",
                mountingStyle: "encastre",
                keyAttributes: ["30 po", "polymarbre", "lavabo integre"],
                searchKeywords: ["lavabo", "polymarbre", "vanite"]
            })
        },
        tags: ["lavabo", "polymarbre", "vanite"]
    }),

    createSeed({
        key: "bathroom-light-rona-edinburgh-led",
        supplierName: "RONA",
        supplierId: "rona",
        href: "https://www.rona.ca/fr/produit/luminaire-pour-meuble-salle-de-bains-edinburgh-globe-electric-noir-mat-24-po-19-w-a-del-integrees-a-intensite-variable-91003463-332076564",
        roomKind: "bathroom",
        targetElement: "Éclairage",
        variantKeys: ["default"],
        fallback: {
            title: "Luminaire pour meuble salle de bains Edinburgh Globe Electric noir mat 24 po à DEL intégrées",
            imageUrl: "https://cdn.rona.ca/webassets/images/332076564_FrontFacingImage_frCA_l.jpg",
            price: 0,
            productReference: createComparableProductReference({
                category: "Éclairage",
                title: "Luminaire pour meuble salle de bains Edinburgh Globe Electric noir mat 24 po à DEL intégrées",
                summary: "Barre de vanité noire à DEL intégrées pour salle de bain moderne.",
                dominantColor: "noir",
                finish: "mat",
                style: "contemporain",
                shape: "lineaire",
                keyAttributes: ["DEL integre", "24 po", "intensite variable"],
                searchKeywords: ["luminaire vanite", "DEL", "noir mat"]
            })
        },
        tags: ["luminaire vanite", "DEL", "24 po"]
    }),
    createSeed({
        key: "bathroom-light-rona-lagoon-2light",
        supplierName: "RONA",
        supplierId: "rona",
        href: "https://www.rona.ca/fr/produit/z-lite-luminaire-lagoon-pour-vanite-2-lumieres-noir-mat-703-2v-mb-330009557",
        roomKind: "bathroom",
        targetElement: "Éclairage",
        variantKeys: ["default"],
        fallback: {
            title: "Luminaire Lagoon pour vanité, 2 lumières, noir mat",
            imageUrl: "https://cdn.rona.ca/webassets/images/330009557_MainImage_001_l.jpg",
            price: 0,
            productReference: createComparableProductReference({
                category: "Éclairage",
                title: "Luminaire Lagoon pour vanité, 2 lumières, noir mat",
                summary: "Applique de vanité noire à deux lumières pour composition contemporaine.",
                dominantColor: "noir",
                finish: "mat",
                style: "contemporain",
                shape: "lineaire",
                keyAttributes: ["2 lumieres", "vanite", "noir mat"],
                searchKeywords: ["luminaire vanite", "2 lumieres", "noir"]
            })
        },
        tags: ["luminaire vanite", "2 lumieres", "noir mat"]
    }),
    createSeed({
        key: "bathroom-light-canac-vertuo-ledbar",
        supplierName: "Canac",
        supplierId: "canac",
        href: "https://www.canac.ca/canac/fr/2/p/barre-declairage-noire-a-del-sans-fil-24-po-vertuo/44001993",
        roomKind: "bathroom",
        targetElement: "Éclairage",
        variantKeys: ["default"],
        fetchStrategy: "canacApi",
        apiCode: "44001993",
        fallback: {
            title: "Barre d'éclairage noire à DEL sans fil 24 po VERTUO",
            imageUrl: "https://res.cloudinary.com/canac-prod/image/upload/f_auto,q_auto/44001993-WH-B-BARRE-DEL",
            price: 0,
            productReference: createComparableProductReference({
                category: "Éclairage",
                title: "Barre d'éclairage noire à DEL sans fil 24 po VERTUO",
                summary: "Barre lumineuse noire à DEL au format linéaire pour miroir ou vanité.",
                dominantColor: "noir",
                finish: "mat",
                style: "moderne",
                shape: "lineaire",
                keyAttributes: ["24 po", "sans fil", "DEL"],
                searchKeywords: ["barre eclairage", "DEL", "noir"]
            })
        },
        tags: ["barre eclairage", "DEL", "24 po"]
    }),
    createSeed({
        key: "bathroom-light-baindepot-50104-bk",
        supplierName: "Bain Dépôt",
        supplierId: "bainDepot",
        href: "https://www.baindepot.com/luminaire-pour-meuble-lavabo-au-del-noir-50104-bk.html",
        roomKind: "bathroom",
        targetElement: "Éclairage",
        variantKeys: ["default"],
        fetchStrategy: "bainDepotGraphql",
        urlKey: "luminaire-pour-meuble-lavabo-au-del-noir-50104-bk",
        fallback: {
            title: "Luminaire pour meuble-lavabo au DEL noir 24\"",
            imageUrl: "https://www.baindepot.com/media/catalog/product/5/0/50104_BK_01a2.jpg",
            price: 0,
            productReference: createComparableProductReference({
                category: "Éclairage",
                title: "Luminaire pour meuble-lavabo au DEL noir 24\"",
                summary: "Barre lumineuse noire DEL pour meuble-lavabo et miroir.",
                dominantColor: "noir",
                finish: "mat",
                style: "moderne",
                shape: "lineaire",
                keyAttributes: ["24 po", "DEL", "vanite"],
                searchKeywords: ["luminaire vanite", "DEL", "noir"]
            })
        },
        tags: ["luminaire vanite", "DEL", "24 po"]
    }),
    createSeed({
        key: "bathroom-light-baindepot-50101-w1",
        supplierName: "Bain Dépôt",
        supplierId: "bainDepot",
        href: "https://www.baindepot.com/luminaire-de-vanite-au-led-1-lumiere-noir-50101-w1.html",
        roomKind: "bathroom",
        targetElement: "Éclairage",
        variantKeys: ["default"],
        fetchStrategy: "bainDepotGraphql",
        urlKey: "luminaire-de-vanite-au-led-1-lumiere-noir-50101-w1",
        fallback: {
            title: "Luminaire de vanité au LED 1 lumière noir",
            imageUrl: "https://www.baindepot.com/media/catalog/product/5/0/50101_W1_fd34.jpg",
            price: 0,
            productReference: createComparableProductReference({
                category: "Éclairage",
                title: "Luminaire de vanité au LED 1 lumière noir",
                summary: "Applique de vanité noire à LED au profil minimaliste.",
                dominantColor: "noir",
                finish: "mat",
                style: "minimaliste",
                shape: "lineaire",
                keyAttributes: ["1 lumiere", "LED", "vanite"],
                searchKeywords: ["luminaire vanite", "LED", "noir"]
            })
        },
        tags: ["luminaire vanite", "1 lumiere", "LED"]
    })
];

function extractCanacCode(href = "") {
    return normalizeText(href).replace(/\/+$/, "").split("/").pop();
}

function extractBainDepotUrlKey(href = "") {
    try {
        const pathname = new URL(href).pathname;
        return normalizeText(pathname.split("/").pop()).replace(/\.html$/i, "");
    } catch {
        return normalizeText(href).replace(/\.html.*$/i, "").split("/").pop();
    }
}

function createBainDepotMediaUrl(file = "") {
    const normalizedFile = normalizeText(file);

    if (!normalizedFile) {
        return "";
    }

    if (/^https?:\/\//i.test(normalizedFile)) {
        return normalizedFile;
    }

    return new URL(`media/catalog/product${normalizedFile.startsWith("/") ? normalizedFile : `/${normalizedFile}`}`, "https://www.baindepot.com/").toString();
}

async function fetchJson(url) {
    const response = await fetch(url, {
        headers: {
            accept: "application/json",
            "accept-language": "fr-CA,fr;q=0.9,en;q=0.8",
            "user-agent": "Mozilla/5.0"
        }
    });

    if (!response.ok) {
        throw new Error(`Request failed with status ${response.status} for ${url}`);
    }

    return response.json();
}

async function fetchCanacData(seed) {
    const code = normalizeText(seed.apiCode || extractCanacCode(seed.href));

    if (!code) {
        return null;
    }

    const url = `https://apisapcc.canac.ca/occ/v2/canac/products/${encodeURIComponent(code)}?fields=code,images(url),name,price(formattedValue,value),url&lang=fr&curr=CAD&baseSite=canac&store=2`;
    const result = await fetchJson(url);
    const imageUrl = normalizeText(result?.images?.find((image) => normalizeText(image?.url))?.url);

    return {
        title: normalizeText(result?.name),
        imageUrl,
        price: Number(result?.price?.value || 0) || 0,
        priceLabel: normalizeText(result?.price?.formattedValue),
        href: normalizeText(result?.url).startsWith("/p/") || normalizeText(result?.url).startsWith("/2/p/")
            ? `https://www.canac.ca/canac/fr${normalizeText(result.url)}`
            : seed.href
    };
}

function pickBainDepotItem(items = [], urlKey = "") {
    const normalizedUrlKey = normalizeText(urlKey);
    const exactMatch = (Array.isArray(items) ? items : []).find((item) => normalizeText(item?.url_key) === normalizedUrlKey);

    return exactMatch || (Array.isArray(items) ? items[0] : null) || null;
}

function pickBainDepotImage(item = {}, fallbackImageUrl = "") {
    const smallImage = normalizeText(item?.small_image?.url);

    if (smallImage && !smallImage.includes("/placeholder/")) {
        return smallImage;
    }

    const galleryImage = (Array.isArray(item?.media_gallery_entries) ? item.media_gallery_entries : [])
        .filter((entry) => entry && entry.disabled !== true)
        .sort((left, right) => Number(left?.position || 0) - Number(right?.position || 0))
        .map((entry) => createBainDepotMediaUrl(entry?.file))
        .find(Boolean);

    return galleryImage || normalizeText(fallbackImageUrl);
}

async function fetchBainDepotData(seed) {
    const urlKey = normalizeText(seed.urlKey || extractBainDepotUrlKey(seed.href));

    if (!urlKey) {
        return null;
    }

    const query = "query getProductDetailForProductPage($urlKey:String!){products(filter:{url_key:{eq:$urlKey}}){items{name sku url_key small_image{url} media_gallery_entries{file position label disabled} price_range{maximum_price{final_price{currency value}}}}}}";
    const variables = JSON.stringify({ urlKey });
    const url = `https://www.baindepot.com/graphql?query=${encodeURIComponent(query)}&operationName=getProductDetailForProductPage&variables=${encodeURIComponent(variables)}`;
    const result = await fetchJson(url);
    const item = pickBainDepotItem(result?.data?.products?.items, urlKey);

    if (!item) {
        return null;
    }

    return {
        title: normalizeText(item?.name),
        imageUrl: pickBainDepotImage(item, seed?.fallback?.imageUrl),
        price: Number(item?.price_range?.maximum_price?.final_price?.value || 0) || 0,
        href: seed.href,
        modelNumber: normalizeText(item?.sku)
    };
}

async function hydrateSeed(seed) {
    try {
        if (seed.fetchStrategy === "canacApi") {
            const canacData = await fetchCanacData(seed);
            return canacData ? { ...seed.fallback, ...canacData, note: `${NOTE} (Canac API)` } : { ...seed.fallback, note: `${NOTE} (seed fallback)` };
        }

        if (seed.fetchStrategy === "bainDepotGraphql") {
            const bainDepotData = await fetchBainDepotData(seed);
            return bainDepotData ? { ...seed.fallback, ...bainDepotData, note: `${NOTE} (Bain Dépôt GraphQL)` } : { ...seed.fallback, note: `${NOTE} (seed fallback)` };
        }
    } catch (error) {
        console.warn(`Falling back to seeded data for ${seed.key}: ${error.message}`);
    }

    return {
        ...seed.fallback,
        note: seed.fetchStrategy === "fallback"
            ? `${NOTE} (seeded merchant metadata)`
            : `${NOTE} (seed fallback)`
    };
}

function buildProductReference(seed, hydratedData) {
    const fallbackReference = seed?.fallback?.productReference || {};
    const title = normalizeText(hydratedData?.title || fallbackReference?.productTitle);

    return {
        ...fallbackReference,
        productTitle: title,
        summary: normalizeText(fallbackReference?.summary || title),
        appearanceSignature: [
            fallbackReference?.dominantColor,
            fallbackReference?.finish,
            fallbackReference?.style,
            fallbackReference?.pattern,
            fallbackReference?.shape,
            fallbackReference?.mountingStyle
        ].filter(Boolean).join(" • "),
        keyAttributes: uniqueTextList(fallbackReference?.keyAttributes || [], 12),
        searchKeywords: uniqueTextList(fallbackReference?.searchKeywords || [], 16),
        secondaryColors: uniqueTextList(fallbackReference?.secondaryColors || [], 4)
    };
}

function createEntry(seed, hydratedData) {
    const productReference = buildProductReference(seed, hydratedData);
    const title = normalizeText(hydratedData?.title || seed?.fallback?.title);
    const href = normalizeText(hydratedData?.href || seed.href);
    const imageUrl = normalizeText(hydratedData?.imageUrl || seed?.fallback?.imageUrl);
    const modelNumber = normalizeText(hydratedData?.modelNumber || seed?.apiCode || seed?.urlKey || "");

    return {
        code: seed.key,
        title,
        supplierName: seed.supplierName,
        supplierId: seed.supplierId,
        href,
        imageUrl,
        price: Number(hydratedData?.price || seed?.fallback?.price || 0) || 0,
        priceLabel: normalizeText(hydratedData?.priceLabel),
        modelNumber,
        note: normalizeText(hydratedData?.note || NOTE),
        roomKinds: [seed.roomKind],
        targetElements: [seed.targetElement],
        variantKeys: uniqueTextList(seed.variantKeys || ["default"], 6),
        bankCategories: ["recommended-merchant"],
        tags: uniqueTextList([
            ...(seed.tags || []),
            ...(productReference?.searchKeywords || []),
            ...(productReference?.keyAttributes || []),
            seed.targetElement,
            seed.supplierName
        ], 24),
        productReference
    };
}

function validateEntries(entries = []) {
    entries.forEach((entry) => {
        ["code", "title", "supplierName", "supplierId", "href", "imageUrl"].forEach((fieldName) => {
            if (!normalizeText(entry?.[fieldName])) {
                throw new Error(`Missing ${fieldName} for generated merchant entry ${entry?.code || "unknown"}.`);
            }
        });
    });

    const targetSummary = entries.reduce((summary, entry) => {
        (Array.isArray(entry?.targetElements) ? entry.targetElements : []).forEach((targetElement) => {
            const key = normalizeText(targetElement);

            if (key) {
                summary[key] = (summary[key] || 0) + 1;
            }
        });

        return summary;
    }, {});

    Object.entries(TARGET_MINIMUMS).forEach(([targetElement, minimumCount]) => {
        const actualCount = Number(targetSummary[targetElement] || 0) || 0;

        if (actualCount < minimumCount) {
            throw new Error(`Expected at least ${minimumCount} generated merchant entries for ${targetElement}, received ${actualCount}.`);
        }
    });

    const supplierSummary = entries.reduce((summary, entry) => {
        const key = normalizeText(entry?.supplierName);

        if (key) {
            summary[key] = (summary[key] || 0) + 1;
        }

        return summary;
    }, {});

    return { targetSummary, supplierSummary };
}

async function main() {
    const hydratedEntries = [];

    for (const seed of SEED_DEFINITIONS) {
        const hydratedData = await hydrateSeed(seed);
        hydratedEntries.push(createEntry(seed, hydratedData));
    }

    const entries = hydratedEntries.sort((left, right) => {
        const leftTarget = normalizeText(left?.targetElements?.[0]);
        const rightTarget = normalizeText(right?.targetElements?.[0]);

        if (leftTarget !== rightTarget) {
            return leftTarget.localeCompare(rightTarget, "fr", { sensitivity: "base" });
        }

        const leftSupplier = normalizeText(left?.supplierName);
        const rightSupplier = normalizeText(right?.supplierName);

        if (leftSupplier !== rightSupplier) {
            return leftSupplier.localeCompare(rightSupplier, "fr", { sensitivity: "base" });
        }

        return normalizeText(left?.title).localeCompare(normalizeText(right?.title), "fr", { sensitivity: "base" });
    });

    const { targetSummary, supplierSummary } = validateEntries(entries);
    const output = [
        `export const RECOMMENDED_MERCHANT_IMAGE_BANK_GENERATED_AT = ${JSON.stringify(new Date().toISOString())};`,
        `export const RECOMMENDED_MERCHANT_IMAGE_BANK_SOURCE = ${JSON.stringify("Seeded merchant product pages with Canac API and Bain Dépôt GraphQL enrichment")};`,
        `export const RECOMMENDED_MERCHANT_IMAGE_BANK_TOTAL_COUNT = ${entries.length};`,
        `export const RECOMMENDED_MERCHANT_IMAGE_BANK_TARGET_SUMMARY = ${JSON.stringify(targetSummary, null, 2)};`,
        `export const RECOMMENDED_MERCHANT_IMAGE_BANK_SUPPLIER_SUMMARY = ${JSON.stringify(supplierSummary, null, 2)};`,
        `export const RECOMMENDED_MERCHANT_IMAGE_BANK = ${JSON.stringify(entries, null, 2)};`
    ].join("\n\n");

    await fs.writeFile(OUTPUT_PATH, `${output}\n`, "utf8");

    console.log(`Wrote ${entries.length} generated merchant entries to ${OUTPUT_PATH}`);
    console.log(JSON.stringify({ targetSummary, supplierSummary }, null, 2));
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});