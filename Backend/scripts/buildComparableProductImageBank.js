const fs = require("fs/promises");
const path = require("path");

const SEARCH_ENDPOINT = "https://www.homedepot.ca/api/search/v1/search";
const SEARCH_CONTEXT = {
    store: "7149",
    postalCode: "H2S3S1",
    lang: "en",
    pageSize: 40
};
const TARGET_MINIMUM_COUNT = 1000;
const TARGET_CATEGORY_MINIMUMS = {
    Armoires: 500,
    "Meuble lavabo": 500
};
const OUTPUT_PATH = path.join(__dirname, "..", "..", "Frontend", "src", "productImageBank.generated.js");

const QUERY_DEFINITIONS = [
    { roomKind: "kitchen", targetElement: "Dosseret", bankCategory: "backsplash", query: "subway tile white", tags: ["dosseret", "backsplash", "subway", "metro", "white", "blanc", "tile", "tuile"] },
    { roomKind: "kitchen", targetElement: "Dosseret", bankCategory: "backsplash", query: "subway tile black", tags: ["dosseret", "backsplash", "subway", "metro", "black", "noir", "tile", "tuile"] },
    { roomKind: "kitchen", targetElement: "Dosseret", bankCategory: "backsplash", query: "hexagon tile white", tags: ["dosseret", "backsplash", "hexagon", "hexagone", "white", "blanc", "tile", "tuile"] },
    { roomKind: "kitchen", targetElement: "Dosseret", bankCategory: "backsplash", query: "glass mosaic tile white", tags: ["dosseret", "backsplash", "glass", "verre", "mosaic", "mosaique", "white", "blanc"] },
    { roomKind: "kitchen", targetElement: "Dosseret", bankCategory: "backsplash", query: "zellige wall tile", tags: ["dosseret", "backsplash", "zellige", "wall", "mur", "tile", "tuile"] },
    { roomKind: "kitchen", targetElement: "Dosseret", bankCategory: "backsplash", query: "herringbone mosaic tile", tags: ["dosseret", "backsplash", "herringbone", "chevron", "mosaic", "mosaique", "tile", "tuile"] },
    { roomKind: "kitchen", targetElement: "Dosseret", bankCategory: "backsplash", query: "travertine mosaic tile", tags: ["dosseret", "backsplash", "travertine", "travertin", "mosaic", "mosaique", "tile", "tuile"] },
    { roomKind: "kitchen", targetElement: "Dosseret", bankCategory: "backsplash", query: "terrazzo tile", tags: ["dosseret", "backsplash", "terrazzo", "tile", "tuile"] },
    { roomKind: "kitchen", targetElement: "Dosseret", bankCategory: "backsplash", query: "marble look wall tile", tags: ["dosseret", "backsplash", "marble", "marbre", "slab", "wall", "mur", "tile", "tuile"] },
    { roomKind: "bathroom", targetElement: "Tuiles murales", bankCategory: "wall-tile", query: "bathroom wall tile", tags: ["bathroom", "sdb", "wall", "mur", "tile", "tuile"] },
    { roomKind: "bathroom", targetElement: "Tuiles murales", bankCategory: "wall-tile", query: "shower wall tile", tags: ["bathroom", "sdb", "shower", "douche", "wall", "mur", "tile", "tuile"] },

    { roomKind: "kitchen", targetElement: "Plancher", bankCategory: "floor-tile", query: "large format porcelain tile", tags: ["kitchen", "cuisine", "floor", "plancher", "large", "grand", "format", "porcelain", "porcelaine", "tile", "tuile"] },
    { roomKind: "kitchen", targetElement: "Plancher", bankCategory: "floor-tile", query: "12x24 floor tile", tags: ["kitchen", "cuisine", "floor", "plancher", "12x24", "tile", "tuile"] },
    { roomKind: "kitchen", targetElement: "Plancher", bankCategory: "floor-tile", query: "24x48 tile", tags: ["kitchen", "cuisine", "floor", "plancher", "24x48", "large", "grand", "format", "tile", "tuile"] },
    { roomKind: "kitchen", targetElement: "Plancher", bankCategory: "floor-tile", query: "concrete look tile", tags: ["kitchen", "cuisine", "floor", "plancher", "concrete", "beton", "tile", "tuile"] },
    { roomKind: "kitchen", targetElement: "Plancher", bankCategory: "floor-tile", query: "stone look tile", tags: ["kitchen", "cuisine", "floor", "plancher", "stone", "pierre", "tile", "tuile"] },
    { roomKind: "kitchen", targetElement: "Plancher", bankCategory: "floor-tile", query: "wood look porcelain tile", tags: ["kitchen", "cuisine", "floor", "plancher", "wood", "bois", "porcelain", "porcelaine", "tile", "tuile"] },
    { roomKind: "bathroom", targetElement: "Plancher", bankCategory: "floor-tile", query: "bathroom floor tile", tags: ["bathroom", "sdb", "floor", "plancher", "tile", "tuile"] },
    { roomKind: "bathroom", targetElement: "Plancher", bankCategory: "floor-tile", query: "bathroom terrazzo tile", tags: ["bathroom", "sdb", "floor", "plancher", "terrazzo", "tile", "tuile"] },
    { roomKind: "bathroom", targetElement: "Plancher", bankCategory: "floor-tile", query: "bathroom marble look tile", tags: ["bathroom", "sdb", "floor", "plancher", "marble", "marbre", "tile", "tuile"] },

    { roomKind: "bathroom", targetElement: "Robinetterie", bankCategory: "bathroom-faucet", query: "bathroom faucet black", tags: ["bathroom", "sdb", "faucet", "robinetterie", "black", "noir"] },
    { roomKind: "bathroom", targetElement: "Robinetterie", bankCategory: "bathroom-faucet", query: "bathroom faucet brushed nickel", tags: ["bathroom", "sdb", "faucet", "robinetterie", "nickel", "brosse"] },
    { roomKind: "bathroom", targetElement: "Robinetterie", bankCategory: "bathroom-faucet", query: "bathroom faucet gold", tags: ["bathroom", "sdb", "faucet", "robinetterie", "gold", "or", "brass", "laiton"] },
    { roomKind: "bathroom", targetElement: "Robinetterie", bankCategory: "shower-fixture", query: "shower system black", tags: ["bathroom", "sdb", "shower", "douche", "system", "systeme", "faucet", "robinetterie", "black", "noir"] },
    { roomKind: "bathroom", targetElement: "Robinetterie", bankCategory: "tub-fixture", query: "tub filler black", tags: ["bathroom", "sdb", "tub", "bain", "filler", "remplisseur", "faucet", "robinetterie", "black", "noir"] },
    { roomKind: "kitchen", targetElement: "Robinetterie", bankCategory: "kitchen-faucet", query: "kitchen faucet black pull down", tags: ["kitchen", "cuisine", "faucet", "robinetterie", "black", "noir", "pull down"] },
    { roomKind: "kitchen", targetElement: "Robinetterie", bankCategory: "kitchen-faucet", query: "kitchen faucet brushed nickel", tags: ["kitchen", "cuisine", "faucet", "robinetterie", "nickel", "brosse"] },
    { roomKind: "kitchen", targetElement: "Robinetterie", bankCategory: "kitchen-faucet", query: "kitchen faucet brass", tags: ["kitchen", "cuisine", "faucet", "robinetterie", "brass", "laiton", "gold", "or"] },

    { roomKind: "bathroom", targetElement: "Douche", bankCategory: "shower", query: "frameless shower door", tags: ["bathroom", "sdb", "shower", "douche", "door", "porte", "frameless", "sans cadre"] },
    { roomKind: "bathroom", targetElement: "Douche", bankCategory: "shower", query: "shower base", tags: ["bathroom", "sdb", "shower", "douche", "base"] },
    { roomKind: "bathroom", targetElement: "Douche", bankCategory: "shower", query: "alcove shower kit", tags: ["bathroom", "sdb", "shower", "douche", "alcove", "kit"] },
    { roomKind: "bathroom", targetElement: "Douche", bankCategory: "shower", query: "shower wall panel", tags: ["bathroom", "sdb", "shower", "douche", "wall", "mur", "panel", "panneau"] },
    { roomKind: "bathroom", targetElement: "Douche", bankCategory: "shower", query: "walk in shower panel", tags: ["bathroom", "sdb", "shower", "douche", "walk in", "panel", "panneau"] },

    { roomKind: "bathroom", targetElement: "Bain", bankCategory: "bathtub", query: "freestanding bathtub", tags: ["bathroom", "sdb", "bathtub", "bain", "freestanding", "ilot"] },
    { roomKind: "bathroom", targetElement: "Bain", bankCategory: "bathtub", query: "alcove bathtub", tags: ["bathroom", "sdb", "bathtub", "bain", "alcove"] },
    { roomKind: "bathroom", targetElement: "Bain", bankCategory: "bathtub", query: "soaking tub", tags: ["bathroom", "sdb", "bathtub", "bain", "soaking", "profond"] },
    { roomKind: "bathroom", targetElement: "Bain", bankCategory: "bathtub", query: "tub shower combo", tags: ["bathroom", "sdb", "bathtub", "bain", "shower", "douche", "combo"] },

    { roomKind: "bathroom", targetElement: "Toilettes", bankCategory: "toilet", query: "elongated toilet", tags: ["bathroom", "sdb", "toilet", "toilette", "elongated", "allongee"] },
    { roomKind: "bathroom", targetElement: "Toilettes", bankCategory: "toilet", query: "one piece toilet", tags: ["bathroom", "sdb", "toilet", "toilette", "one piece", "monopiece"] },
    { roomKind: "bathroom", targetElement: "Toilettes", bankCategory: "toilet", query: "wall hung toilet", tags: ["bathroom", "sdb", "toilet", "toilette", "wall hung", "murale"] },
    { roomKind: "bathroom", targetElement: "Toilettes", bankCategory: "toilet", query: "dual flush toilet", tags: ["bathroom", "sdb", "toilet", "toilette", "dual flush", "double chasse"] },

    { roomKind: "bathroom", targetElement: "Miroir", bankCategory: "mirror", query: "led bathroom mirror", tags: ["bathroom", "sdb", "mirror", "miroir", "led"] },
    { roomKind: "bathroom", targetElement: "Miroir", bankCategory: "mirror", query: "black framed bathroom mirror", tags: ["bathroom", "sdb", "mirror", "miroir", "black", "noir", "frame", "cadre"] },
    { roomKind: "bathroom", targetElement: "Miroir", bankCategory: "mirror", query: "medicine cabinet mirror", tags: ["bathroom", "sdb", "mirror", "miroir", "medicine cabinet", "pharmacie"] },
    { roomKind: "bathroom", targetElement: "Miroir", bankCategory: "mirror", query: "round bathroom mirror", tags: ["bathroom", "sdb", "mirror", "miroir", "round", "rond"] },

    { roomKind: "shared", targetElement: "Éclairage", bankCategory: "recessed-light", query: "recessed light", tags: ["lighting", "eclairage", "recessed", "encastre", "pot light"] },
    { roomKind: "shared", targetElement: "Éclairage", bankCategory: "recessed-light", query: "slim led recessed light", tags: ["lighting", "eclairage", "recessed", "encastre", "slim", "led"] },
    { roomKind: "shared", targetElement: "Éclairage", bankCategory: "recessed-light", query: "gimbal recessed light", tags: ["lighting", "eclairage", "recessed", "encastre", "gimbal", "directional"] },
    { roomKind: "shared", targetElement: "Éclairage", bankCategory: "recessed-light", query: "4 inch recessed light", tags: ["lighting", "eclairage", "recessed", "encastre", "4 inch"] },
    { roomKind: "shared", targetElement: "Éclairage", bankCategory: "recessed-light", query: "6 inch recessed light", tags: ["lighting", "eclairage", "recessed", "encastre", "6 inch"] },

    { roomKind: "kitchen", targetElement: "Comptoirs", bankCategory: "countertop", query: "laminate countertop", tags: ["kitchen", "cuisine", "countertop", "comptoir", "laminate", "stratifie"] },
    { roomKind: "kitchen", targetElement: "Comptoirs", bankCategory: "countertop", query: "butcher block countertop", tags: ["kitchen", "cuisine", "countertop", "comptoir", "butcher block", "bloc de boucher"] },
    { roomKind: "kitchen", targetElement: "Comptoirs", bankCategory: "countertop", query: "solid surface countertop", tags: ["kitchen", "cuisine", "countertop", "comptoir", "solid surface", "surface solide"] },
    { roomKind: "kitchen", targetElement: "Comptoirs", bankCategory: "countertop", query: "quartz countertop", tags: ["kitchen", "cuisine", "countertop", "comptoir", "quartz"] },

    { roomKind: "kitchen", targetElement: "Armoires", bankCategory: "kitchen-cabinet", query: "kitchen white shaker base cabinet", maxPages: 4, tags: ["kitchen", "cuisine", "cabinet", "cabinetry", "armoires", "base", "lower", "shaker", "white", "blanc"] },
    { roomKind: "kitchen", targetElement: "Armoires", bankCategory: "kitchen-cabinet", query: "kitchen white shaker wall cabinet", maxPages: 4, tags: ["kitchen", "cuisine", "cabinet", "cabinetry", "armoires", "wall", "upper", "shaker", "white", "blanc"] },
    { roomKind: "kitchen", targetElement: "Armoires", bankCategory: "kitchen-cabinet", query: "kitchen grey shaker base cabinet", maxPages: 4, tags: ["kitchen", "cuisine", "cabinet", "cabinetry", "armoires", "base", "lower", "shaker", "grey", "gris"] },
    { roomKind: "kitchen", targetElement: "Armoires", bankCategory: "kitchen-cabinet", query: "kitchen grey shaker wall cabinet", maxPages: 4, tags: ["kitchen", "cuisine", "cabinet", "cabinetry", "armoires", "wall", "upper", "shaker", "grey", "gris"] },
    { roomKind: "kitchen", targetElement: "Armoires", bankCategory: "kitchen-cabinet", query: "kitchen black shaker cabinet", maxPages: 4, tags: ["kitchen", "cuisine", "cabinet", "cabinetry", "armoires", "shaker", "black", "noir"] },
    { roomKind: "kitchen", targetElement: "Armoires", bankCategory: "kitchen-cabinet", query: "kitchen blue shaker cabinet", maxPages: 4, tags: ["kitchen", "cuisine", "cabinet", "cabinetry", "armoires", "shaker", "blue", "bleu"] },
    { roomKind: "kitchen", targetElement: "Armoires", bankCategory: "kitchen-cabinet", query: "kitchen green shaker cabinet", maxPages: 4, tags: ["kitchen", "cuisine", "cabinet", "cabinetry", "armoires", "shaker", "green", "vert"] },
    { roomKind: "kitchen", targetElement: "Armoires", bankCategory: "kitchen-cabinet", query: "kitchen slab cabinet white", maxPages: 4, tags: ["kitchen", "cuisine", "cabinet", "cabinetry", "armoires", "slab", "flat panel", "white", "blanc"] },
    { roomKind: "kitchen", targetElement: "Armoires", bankCategory: "kitchen-cabinet", query: "kitchen slab cabinet grey", maxPages: 4, tags: ["kitchen", "cuisine", "cabinet", "cabinetry", "armoires", "slab", "flat panel", "grey", "gris"] },
    { roomKind: "kitchen", targetElement: "Armoires", bankCategory: "kitchen-cabinet", query: "kitchen matte cabinet", maxPages: 4, tags: ["kitchen", "cuisine", "cabinet", "cabinetry", "armoires", "matte", "mat"] },
    { roomKind: "kitchen", targetElement: "Armoires", bankCategory: "kitchen-cabinet", query: "kitchen oak cabinet", maxPages: 4, tags: ["kitchen", "cuisine", "cabinet", "cabinetry", "armoires", "oak", "chene", "bois"] },
    { roomKind: "kitchen", targetElement: "Armoires", bankCategory: "kitchen-cabinet", query: "kitchen walnut cabinet", maxPages: 3, tags: ["kitchen", "cuisine", "cabinet", "cabinetry", "armoires", "walnut", "noyer", "bois"] },
    { roomKind: "kitchen", targetElement: "Armoires", bankCategory: "kitchen-cabinet", query: "kitchen melamine cabinet", maxPages: 4, tags: ["kitchen", "cuisine", "cabinet", "cabinetry", "armoires", "melamine", "mélamine"] },
    { roomKind: "kitchen", targetElement: "Armoires", bankCategory: "kitchen-cabinet", query: "kitchen pantry cabinet", maxPages: 4, tags: ["kitchen", "cuisine", "cabinet", "cabinetry", "armoires", "pantry", "garde manger", "tall cabinet"] },
    { roomKind: "kitchen", targetElement: "Armoires", bankCategory: "kitchen-cabinet", query: "kitchen corner cabinet", maxPages: 3, tags: ["kitchen", "cuisine", "cabinet", "cabinetry", "armoires", "corner", "coin"] },
    { roomKind: "kitchen", targetElement: "Armoires", bankCategory: "kitchen-cabinet", query: "kitchen island cabinet", maxPages: 3, tags: ["kitchen", "cuisine", "cabinet", "cabinetry", "armoires", "island", "ilot"] },
    { roomKind: "kitchen", targetElement: "Armoires", bankCategory: "kitchen-cabinet", query: "ready to assemble kitchen cabinet", maxPages: 4, tags: ["kitchen", "cuisine", "cabinet", "cabinetry", "armoires", "ready to assemble", "rta", "prete a assembler"] },
    { roomKind: "kitchen", targetElement: "Armoires", bankCategory: "kitchen-cabinet", query: "assembled kitchen cabinet", maxPages: 4, tags: ["kitchen", "cuisine", "cabinet", "cabinetry", "armoires", "assembled", "prete a poser"] },

    { roomKind: "bathroom", targetElement: "Meuble lavabo", bankCategory: "bathroom-vanity", query: "bathroom vanity 24 inch white", maxPages: 4, tags: ["bathroom", "sdb", "vanity", "meuble lavabo", "vanite", "24 inch", "white", "blanc", "single", "simple lavabo"] },
    { roomKind: "bathroom", targetElement: "Meuble lavabo", bankCategory: "bathroom-vanity", query: "bathroom vanity 30 inch white", maxPages: 4, tags: ["bathroom", "sdb", "vanity", "meuble lavabo", "vanite", "30 inch", "white", "blanc", "single", "simple lavabo"] },
    { roomKind: "bathroom", targetElement: "Meuble lavabo", bankCategory: "bathroom-vanity", query: "bathroom vanity 36 inch oak", maxPages: 4, tags: ["bathroom", "sdb", "vanity", "meuble lavabo", "vanite", "36 inch", "oak", "chene", "bois", "single", "simple lavabo"] },
    { roomKind: "bathroom", targetElement: "Meuble lavabo", bankCategory: "bathroom-vanity", query: "bathroom vanity 48 inch oak", maxPages: 4, tags: ["bathroom", "sdb", "vanity", "meuble lavabo", "vanite", "48 inch", "oak", "chene", "bois", "single", "simple lavabo"] },
    { roomKind: "bathroom", targetElement: "Meuble lavabo", bankCategory: "bathroom-vanity", query: "bathroom vanity 60 inch double sink", maxPages: 4, tags: ["bathroom", "sdb", "vanity", "meuble lavabo", "vanite", "60 inch", "double sink", "double lavabo"] },
    { roomKind: "bathroom", targetElement: "Meuble lavabo", bankCategory: "bathroom-vanity", query: "bathroom vanity 72 inch double sink", maxPages: 3, tags: ["bathroom", "sdb", "vanity", "meuble lavabo", "vanite", "72 inch", "double sink", "double lavabo"] },
    { roomKind: "bathroom", targetElement: "Meuble lavabo", bankCategory: "bathroom-vanity", query: "floating bathroom vanity 30 inch", maxPages: 4, tags: ["bathroom", "sdb", "vanity", "meuble lavabo", "vanite", "floating", "flottante", "30 inch"] },
    { roomKind: "bathroom", targetElement: "Meuble lavabo", bankCategory: "bathroom-vanity", query: "floating bathroom vanity 48 inch", maxPages: 4, tags: ["bathroom", "sdb", "vanity", "meuble lavabo", "vanite", "floating", "flottante", "48 inch"] },
    { roomKind: "bathroom", targetElement: "Meuble lavabo", bankCategory: "bathroom-vanity", query: "bathroom vanity black", maxPages: 4, tags: ["bathroom", "sdb", "vanity", "meuble lavabo", "vanite", "black", "noir"] },
    { roomKind: "bathroom", targetElement: "Meuble lavabo", bankCategory: "bathroom-vanity", query: "bathroom vanity blue", maxPages: 4, tags: ["bathroom", "sdb", "vanity", "meuble lavabo", "vanite", "blue", "bleu"] },
    { roomKind: "bathroom", targetElement: "Meuble lavabo", bankCategory: "bathroom-vanity", query: "bathroom vanity green", maxPages: 3, tags: ["bathroom", "sdb", "vanity", "meuble lavabo", "vanite", "green", "vert"] },
    { roomKind: "bathroom", targetElement: "Meuble lavabo", bankCategory: "bathroom-vanity", query: "bathroom vanity beige", maxPages: 3, tags: ["bathroom", "sdb", "vanity", "meuble lavabo", "vanite", "beige", "taupe"] },
    { roomKind: "bathroom", targetElement: "Meuble lavabo", bankCategory: "bathroom-vanity", query: "bathroom vanity shaker", maxPages: 4, tags: ["bathroom", "sdb", "vanity", "meuble lavabo", "vanite", "shaker"] },
    { roomKind: "bathroom", targetElement: "Meuble lavabo", bankCategory: "bathroom-vanity", query: "bathroom vanity modern", maxPages: 4, tags: ["bathroom", "sdb", "vanity", "meuble lavabo", "vanite", "modern", "moderne", "contemporary", "contemporain"] },
    { roomKind: "bathroom", targetElement: "Meuble lavabo", bankCategory: "bathroom-vanity", query: "bathroom vanity rustic oak", maxPages: 3, tags: ["bathroom", "sdb", "vanity", "meuble lavabo", "vanite", "rustic", "rustique", "oak", "chene"] },
    { roomKind: "bathroom", targetElement: "Meuble lavabo", bankCategory: "bathroom-vanity", query: "bathroom vanity with top", maxPages: 4, tags: ["bathroom", "sdb", "vanity", "meuble lavabo", "vanite", "with top", "avec comptoir"] },
    { roomKind: "bathroom", targetElement: "Meuble lavabo", bankCategory: "bathroom-vanity", query: "bathroom vanity without top", maxPages: 4, tags: ["bathroom", "sdb", "vanity", "meuble lavabo", "vanite", "without top", "sans comptoir"] },
    { roomKind: "bathroom", targetElement: "Meuble lavabo", bankCategory: "bathroom-vanity", query: "bathroom vanity quartz top", maxPages: 4, tags: ["bathroom", "sdb", "vanity", "meuble lavabo", "vanite", "quartz", "quartz top"] },

    { roomKind: "kitchen", targetElement: "Évier", bankCategory: "sink", query: "kitchen sink stainless undermount", tags: ["kitchen", "cuisine", "sink", "evier", "stainless", "inox", "undermount", "sous plan"] },
    { roomKind: "kitchen", targetElement: "Évier", bankCategory: "sink", query: "farmhouse sink white", tags: ["kitchen", "cuisine", "sink", "evier", "farmhouse", "tablier", "white", "blanc"] },
    { roomKind: "kitchen", targetElement: "Évier", bankCategory: "sink", query: "kitchen sink granite composite black", tags: ["kitchen", "cuisine", "sink", "evier", "granite", "composite", "black", "noir"] },
    { roomKind: "kitchen", targetElement: "Évier", bankCategory: "sink", query: "kitchen sink double bowl 33 inch", tags: ["kitchen", "cuisine", "sink", "evier", "double", "33 inch", "double bac"] },
    { roomKind: "kitchen", targetElement: "Évier", bankCategory: "sink", query: "kitchen sink single bowl 30 inch", tags: ["kitchen", "cuisine", "sink", "evier", "single", "simple", "30 inch", "30 po"] },
    { roomKind: "kitchen", targetElement: "Évier", bankCategory: "sink", query: "farmhouse sink black 33 inch", tags: ["kitchen", "cuisine", "sink", "evier", "farmhouse", "tablier", "black", "noir", "33 inch"] },
    { roomKind: "kitchen", targetElement: "Évier", bankCategory: "sink", query: "kitchen sink workstation", tags: ["kitchen", "cuisine", "sink", "evier", "workstation", "station de travail"] },
    { roomKind: "bathroom", targetElement: "Lavabo", bankCategory: "sink", query: "bathroom vessel sink", tags: ["bathroom", "sdb", "sink", "lavabo", "vessel", "vasque"] },
    { roomKind: "bathroom", targetElement: "Lavabo", bankCategory: "sink", query: "bathroom undermount sink", tags: ["bathroom", "sdb", "sink", "lavabo", "undermount", "sous plan"] },
    { roomKind: "bathroom", targetElement: "Lavabo", bankCategory: "sink", query: "bathroom sink white oval", tags: ["bathroom", "sdb", "sink", "lavabo", "white", "blanc", "oval", "ovale"] },
    { roomKind: "bathroom", targetElement: "Lavabo", bankCategory: "sink", query: "pedestal sink white", tags: ["bathroom", "sdb", "sink", "lavabo", "pedestal", "piedestal", "white", "blanc"] },
    { roomKind: "bathroom", targetElement: "Lavabo", bankCategory: "sink", query: "bathroom sink rectangular white", tags: ["bathroom", "sdb", "sink", "lavabo", "rectangular", "rectangulaire", "white", "blanc"] },

    { roomKind: "kitchen", targetElement: "Hotte", bankCategory: "range-hood", query: "range hood wall mount stainless 30 inch", maxPages: 3, tags: ["kitchen", "cuisine", "hood", "hotte", "wall mount", "murale", "stainless", "inox", "30 inch"] },
    { roomKind: "kitchen", targetElement: "Hotte", bankCategory: "range-hood", query: "range hood under cabinet 30 inch", maxPages: 3, tags: ["kitchen", "cuisine", "hood", "hotte", "under cabinet", "sous armoire", "30 inch"] },
    { roomKind: "kitchen", targetElement: "Hotte", bankCategory: "range-hood", query: "range hood chimney style stainless", maxPages: 3, tags: ["kitchen", "cuisine", "hood", "hotte", "chimney", "cheminee", "stainless", "inox"] },
    { roomKind: "kitchen", targetElement: "Hotte", bankCategory: "range-hood", query: "range hood island mount", maxPages: 2, tags: ["kitchen", "cuisine", "hood", "hotte", "island", "ilot"] },
    { roomKind: "kitchen", targetElement: "Hotte", bankCategory: "range-hood", query: "range hood black wall mount", maxPages: 2, tags: ["kitchen", "cuisine", "hood", "hotte", "black", "noir", "wall mount", "murale"] },
    { roomKind: "kitchen", targetElement: "Hotte", bankCategory: "range-hood", query: "range hood convertible white", maxPages: 2, tags: ["kitchen", "cuisine", "hood", "hotte", "convertible", "white", "blanc"] },
    { roomKind: "kitchen", targetElement: "Hotte", bankCategory: "range-hood", query: "range hood slim under cabinet", maxPages: 2, tags: ["kitchen", "cuisine", "hood", "hotte", "slim", "mince", "under cabinet", "sous armoire"] },
    { roomKind: "kitchen", targetElement: "Hotte", bankCategory: "range-hood", query: "range hood 36 inch wall mount", maxPages: 2, tags: ["kitchen", "cuisine", "hood", "hotte", "36 inch", "wall mount", "murale"] },

    { roomKind: "kitchen", targetElement: "Poignées", bankCategory: "cabinet-hardware", query: "cabinet pull black 5 inch", maxPages: 3, tags: ["kitchen", "cuisine", "pull", "poignee", "black", "noir", "5 inch", "5 po"] },
    { roomKind: "kitchen", targetElement: "Poignées", bankCategory: "cabinet-hardware", query: "cabinet pull brushed nickel", maxPages: 3, tags: ["kitchen", "cuisine", "pull", "poignee", "nickel", "brosse", "nickele"] },
    { roomKind: "kitchen", targetElement: "Poignées", bankCategory: "cabinet-hardware", query: "cabinet knob black", maxPages: 2, tags: ["kitchen", "cuisine", "knob", "bouton", "black", "noir"] },
    { roomKind: "kitchen", targetElement: "Poignées", bankCategory: "cabinet-hardware", query: "cabinet pull gold brass", maxPages: 2, tags: ["kitchen", "cuisine", "pull", "poignee", "gold", "or", "brass", "laiton"] },
    { roomKind: "kitchen", targetElement: "Poignées", bankCategory: "cabinet-hardware", query: "cabinet pull matte black bar", maxPages: 3, tags: ["kitchen", "cuisine", "pull", "poignee", "matte", "mat", "black", "noir", "bar"] },
    { roomKind: "kitchen", targetElement: "Poignées", bankCategory: "cabinet-hardware", query: "cabinet knob chrome", maxPages: 2, tags: ["kitchen", "cuisine", "knob", "bouton", "chrome"] },
    { roomKind: "kitchen", targetElement: "Poignées", bankCategory: "cabinet-hardware", query: "cabinet pull stainless steel 7 inch", maxPages: 2, tags: ["kitchen", "cuisine", "pull", "poignee", "stainless", "inox", "7 inch"] },
    { roomKind: "kitchen", targetElement: "Poignées", bankCategory: "cabinet-hardware", query: "cabinet handle modern minimal", maxPages: 2, tags: ["kitchen", "cuisine", "handle", "poignee", "modern", "moderne", "minimal"] },
    { roomKind: "kitchen", targetElement: "Poignées", bankCategory: "cabinet-hardware", query: "cabinet cup pull black", maxPages: 2, tags: ["kitchen", "cuisine", "cup pull", "poignee coquille", "black", "noir"] },
    { roomKind: "kitchen", targetElement: "Poignées", bankCategory: "cabinet-hardware", query: "cabinet finger pull edge", maxPages: 2, tags: ["kitchen", "cuisine", "finger pull", "poignee a bord", "edge", "edge pull"] },

    { roomKind: "kitchen", targetElement: "Cuisinière / Plaque", bankCategory: "range", query: "electric range stainless steel 30 inch", maxPages: 3, tags: ["kitchen", "cuisine", "range", "cuisiniere", "electric", "electrique", "stainless", "inox", "30 inch"] },
    { roomKind: "kitchen", targetElement: "Cuisinière / Plaque", bankCategory: "range", query: "gas range stainless steel 30 inch", maxPages: 3, tags: ["kitchen", "cuisine", "range", "cuisiniere", "gas", "gaz", "stainless", "inox", "30 inch"] },
    { roomKind: "kitchen", targetElement: "Cuisinière / Plaque", bankCategory: "range", query: "induction cooktop 30 inch", maxPages: 2, tags: ["kitchen", "cuisine", "cooktop", "plaque", "induction", "30 inch"] },
    { roomKind: "kitchen", targetElement: "Cuisinière / Plaque", bankCategory: "range", query: "slide in range stainless", maxPages: 3, tags: ["kitchen", "cuisine", "range", "cuisiniere", "slide in", "encastrable", "stainless", "inox"] },
    { roomKind: "kitchen", targetElement: "Cuisinière / Plaque", bankCategory: "range", query: "electric cooktop black 30", maxPages: 2, tags: ["kitchen", "cuisine", "cooktop", "plaque", "electric", "electrique", "black", "noir"] },
    { roomKind: "kitchen", targetElement: "Cuisinière / Plaque", bankCategory: "range", query: "gas cooktop stainless 36 inch", maxPages: 2, tags: ["kitchen", "cuisine", "cooktop", "plaque", "gas", "gaz", "stainless", "inox", "36 inch"] },

    { roomKind: "kitchen", targetElement: "Réfrigérateur", bankCategory: "refrigerator", query: "french door refrigerator stainless", maxPages: 3, tags: ["kitchen", "cuisine", "refrigerator", "refrigerateur", "french door", "portes francaises", "stainless", "inox"] },
    { roomKind: "kitchen", targetElement: "Réfrigérateur", bankCategory: "refrigerator", query: "side by side refrigerator stainless", maxPages: 2, tags: ["kitchen", "cuisine", "refrigerator", "refrigerateur", "side by side", "cote a cote", "stainless", "inox"] },
    { roomKind: "kitchen", targetElement: "Réfrigérateur", bankCategory: "refrigerator", query: "bottom freezer refrigerator", maxPages: 2, tags: ["kitchen", "cuisine", "refrigerator", "refrigerateur", "bottom freezer", "congelateur inferieur"] },
    { roomKind: "kitchen", targetElement: "Réfrigérateur", bankCategory: "refrigerator", query: "counter depth refrigerator stainless", maxPages: 2, tags: ["kitchen", "cuisine", "refrigerator", "refrigerateur", "counter depth", "faible profondeur", "stainless", "inox"] },
    { roomKind: "kitchen", targetElement: "Réfrigérateur", bankCategory: "refrigerator", query: "top freezer refrigerator white", maxPages: 2, tags: ["kitchen", "cuisine", "refrigerator", "refrigerateur", "top freezer", "congelateur superieur", "white", "blanc"] },
    { roomKind: "kitchen", targetElement: "Réfrigérateur", bankCategory: "refrigerator", query: "compact refrigerator apartment", maxPages: 2, tags: ["kitchen", "cuisine", "refrigerator", "refrigerateur", "compact", "apartment", "petit"] },

    { roomKind: "kitchen", targetElement: "Robinetterie", bankCategory: "kitchen-faucet", query: "kitchen faucet chrome pull down", tags: ["kitchen", "cuisine", "faucet", "robinetterie", "chrome", "pull down"] },
    { roomKind: "kitchen", targetElement: "Robinetterie", bankCategory: "kitchen-faucet", query: "kitchen faucet stainless steel", tags: ["kitchen", "cuisine", "faucet", "robinetterie", "stainless", "inox"] },
    { roomKind: "kitchen", targetElement: "Robinetterie", bankCategory: "kitchen-faucet", query: "kitchen faucet touchless", tags: ["kitchen", "cuisine", "faucet", "robinetterie", "touchless", "sans contact"] },
    { roomKind: "kitchen", targetElement: "Robinetterie", bankCategory: "kitchen-faucet", query: "kitchen faucet with sprayer", tags: ["kitchen", "cuisine", "faucet", "robinetterie", "sprayer", "douchette"] },

    { roomKind: "kitchen", targetElement: "Comptoirs", bankCategory: "countertop", query: "granite countertop prefab", tags: ["kitchen", "cuisine", "countertop", "comptoir", "granite", "granit", "prefab"] },
    { roomKind: "kitchen", targetElement: "Comptoirs", bankCategory: "countertop", query: "marble countertop white", tags: ["kitchen", "cuisine", "countertop", "comptoir", "marble", "marbre", "white", "blanc"] },
    { roomKind: "kitchen", targetElement: "Comptoirs", bankCategory: "countertop", query: "quartz countertop white veined", tags: ["kitchen", "cuisine", "countertop", "comptoir", "quartz", "white", "blanc", "veine", "veined"] },
    { roomKind: "kitchen", targetElement: "Comptoirs", bankCategory: "countertop", query: "butcher block countertop maple", tags: ["kitchen", "cuisine", "countertop", "comptoir", "butcher block", "bloc de boucher", "maple", "erable"] },
    { roomKind: "kitchen", targetElement: "Comptoirs", bankCategory: "countertop", query: "concrete countertop", tags: ["kitchen", "cuisine", "countertop", "comptoir", "concrete", "beton"] },

    { roomKind: "bathroom", targetElement: "Tuiles murales", bankCategory: "wall-tile", query: "white subway tile 3x6", tags: ["bathroom", "sdb", "wall", "mur", "tile", "tuile", "subway", "metro", "3x6", "white", "blanc"] },
    { roomKind: "bathroom", targetElement: "Tuiles murales", bankCategory: "wall-tile", query: "bathroom mosaic tile white", tags: ["bathroom", "sdb", "wall", "mur", "tile", "tuile", "mosaic", "mosaique", "white", "blanc"] },
    { roomKind: "bathroom", targetElement: "Tuiles murales", bankCategory: "wall-tile", query: "shower niche tile", tags: ["bathroom", "sdb", "wall", "mur", "tile", "tuile", "shower", "douche", "niche"] },
    { roomKind: "bathroom", targetElement: "Tuiles murales", bankCategory: "wall-tile", query: "large format wall tile bathroom", tags: ["bathroom", "sdb", "wall", "mur", "tile", "tuile", "large format", "grand format"] },
    { roomKind: "bathroom", targetElement: "Tuiles murales", bankCategory: "wall-tile", query: "marble look wall tile white", tags: ["bathroom", "sdb", "wall", "mur", "tile", "tuile", "marble", "marbre", "white", "blanc"] },

    { roomKind: "kitchen", targetElement: "Armoires", bankCategory: "kitchen-cabinet", query: "kitchen cabinet lacquered white", maxPages: 3, tags: ["kitchen", "cuisine", "cabinet", "cabinetry", "armoires", "lacquered", "laque", "white", "blanc"] },
    { roomKind: "kitchen", targetElement: "Armoires", bankCategory: "kitchen-cabinet", query: "kitchen cabinet lacquered grey", maxPages: 3, tags: ["kitchen", "cuisine", "cabinet", "cabinetry", "armoires", "lacquered", "laque", "grey", "gris"] },
    { roomKind: "kitchen", targetElement: "Armoires", bankCategory: "kitchen-cabinet", query: "kitchen cabinet mdf white", maxPages: 3, tags: ["kitchen", "cuisine", "cabinet", "cabinetry", "armoires", "mdf", "white", "blanc"] },
    { roomKind: "kitchen", targetElement: "Armoires", bankCategory: "kitchen-cabinet", query: "kitchen cabinet mdf grey", maxPages: 3, tags: ["kitchen", "cuisine", "cabinet", "cabinetry", "armoires", "mdf", "grey", "gris"] },
    { roomKind: "kitchen", targetElement: "Armoires", bankCategory: "kitchen-cabinet", query: "kitchen cabinet beige greige", maxPages: 3, tags: ["kitchen", "cuisine", "cabinet", "cabinetry", "armoires", "beige", "greige", "taupe"] },
    { roomKind: "kitchen", targetElement: "Armoires", bankCategory: "kitchen-cabinet", query: "kitchen cabinet navy blue dark", maxPages: 2, tags: ["kitchen", "cuisine", "cabinet", "cabinetry", "armoires", "navy", "marine", "dark blue", "bleu fonce"] },
    { roomKind: "kitchen", targetElement: "Armoires", bankCategory: "kitchen-cabinet", query: "kitchen cabinet thermofoil white", maxPages: 3, tags: ["kitchen", "cuisine", "cabinet", "cabinetry", "armoires", "thermofoil", "thermoplastique", "white", "blanc"] },
    { roomKind: "kitchen", targetElement: "Armoires", bankCategory: "kitchen-cabinet", query: "kitchen cabinet glass door wall", maxPages: 2, tags: ["kitchen", "cuisine", "cabinet", "cabinetry", "armoires", "glass", "verre", "door", "porte", "wall", "murale"] },
    { roomKind: "kitchen", targetElement: "Armoires", bankCategory: "kitchen-cabinet", query: "kitchen drawer base cabinet 36", maxPages: 2, tags: ["kitchen", "cuisine", "cabinet", "cabinetry", "armoires", "drawer", "tiroir", "base", "36 inch"] },
    { roomKind: "kitchen", targetElement: "Armoires", bankCategory: "kitchen-cabinet", query: "kitchen cabinet lazy susan corner", maxPages: 2, tags: ["kitchen", "cuisine", "cabinet", "cabinetry", "armoires", "lazy susan", "corner", "coin", "carousel"] }
];

function normalizeText(value) {
    return String(value || "").trim();
}

function uniqueTextList(values = []) {
    return Array.from(new Set((Array.isArray(values) ? values : [])
        .map((value) => normalizeText(value))
        .filter(Boolean)));
}

function buildSearchUrl(queryDefinition, pageNumber = 1) {
    const url = new URL(SEARCH_ENDPOINT);
    url.searchParams.set("q", queryDefinition.query);
    url.searchParams.set("store", SEARCH_CONTEXT.store);
    url.searchParams.set("page", String(pageNumber));
    url.searchParams.set("pageSize", String(SEARCH_CONTEXT.pageSize));
    url.searchParams.set("postalCode", SEARCH_CONTEXT.postalCode);
    url.searchParams.set("lang", SEARCH_CONTEXT.lang);
    return url.toString();
}

async function fetchQueryProducts(queryDefinition) {
    const maxPages = Math.max(Number(queryDefinition?.maxPages || 1) || 1, 1);
    const products = [];

    for (let pageNumber = 1; pageNumber <= maxPages; pageNumber += 1) {
        const response = await fetch(buildSearchUrl(queryDefinition, pageNumber), {
            headers: {
                "accept": "application/json",
                "accept-language": "en-CA,en;q=0.9",
                "user-agent": "Mozilla/5.0"
            }
        });

        if (!response.ok) {
            throw new Error(`Home Depot search API request failed for \"${queryDefinition.query}\" on page ${pageNumber} with status ${response.status}.`);
        }

        const result = await response.json();
        const pageProducts = Array.isArray(result?.products) ? result.products : [];

        if (pageProducts.length === 0) {
            break;
        }

        products.push(...pageProducts);

        if (pageProducts.length < SEARCH_CONTEXT.pageSize) {
            break;
        }
    }

    return products;
}

function createBankEntry(product, queryDefinition) {
    const productCode = normalizeText(product?.code || product?.pricing?.productId);
    const relativeUrl = normalizeText(product?.url);
    const href = relativeUrl
        ? new URL(relativeUrl, "https://www.homedepot.ca").toString()
        : "";
    const imageUrl = normalizeText(product?.imageUrl);

    if (!productCode || !href || !imageUrl) {
        return null;
    }

    return {
        code: productCode,
        title: normalizeText(product?.name),
        supplierName: "Home Depot Canada",
        supplierId: "homeDepot",
        href,
        imageUrl,
        brand: normalizeText(product?.brand),
        modelNumber: normalizeText(product?.modelNumber),
        price: Number(product?.pricing?.displayPrice?.value || 0) || 0,
        priceLabel: normalizeText(product?.pricing?.displayPrice?.formattedValue),
        rating: Number(product?.productRating?.averageRating || 0) || 0,
        reviewCount: Number(product?.productRating?.totalReviews || 0) || 0,
        note: "Banked Home Depot product image",
        roomKinds: uniqueTextList([queryDefinition.roomKind]),
        targetElements: uniqueTextList([queryDefinition.targetElement]),
        bankCategories: uniqueTextList([queryDefinition.bankCategory]),
        searchQueries: uniqueTextList([queryDefinition.query]),
        tags: uniqueTextList(queryDefinition.tags)
    };
}

function mergeBankEntry(currentEntry, nextEntry) {
    return {
        ...currentEntry,
        title: currentEntry.title || nextEntry.title,
        brand: currentEntry.brand || nextEntry.brand,
        modelNumber: currentEntry.modelNumber || nextEntry.modelNumber,
        price: currentEntry.price || nextEntry.price,
        priceLabel: currentEntry.priceLabel || nextEntry.priceLabel,
        rating: Math.max(Number(currentEntry.rating || 0) || 0, Number(nextEntry.rating || 0) || 0),
        reviewCount: Math.max(Number(currentEntry.reviewCount || 0) || 0, Number(nextEntry.reviewCount || 0) || 0),
        roomKinds: uniqueTextList([...(currentEntry.roomKinds || []), ...(nextEntry.roomKinds || [])]),
        targetElements: uniqueTextList([...(currentEntry.targetElements || []), ...(nextEntry.targetElements || [])]),
        bankCategories: uniqueTextList([...(currentEntry.bankCategories || []), ...(nextEntry.bankCategories || [])]),
        searchQueries: uniqueTextList([...(currentEntry.searchQueries || []), ...(nextEntry.searchQueries || [])]),
        tags: uniqueTextList([...(currentEntry.tags || []), ...(nextEntry.tags || [])])
    };
}

function buildTargetSummary(entries = []) {
    return entries.reduce((summary, entry) => {
        (Array.isArray(entry.targetElements) ? entry.targetElements : []).forEach((targetElement) => {
            const key = normalizeText(targetElement);

            if (!key) {
                return;
            }

            summary[key] = (summary[key] || 0) + 1;
        });

        return summary;
    }, {});
}

function validateTargetMinimums(entries = []) {
    const targetSummary = buildTargetSummary(entries);

    Object.entries(TARGET_CATEGORY_MINIMUMS).forEach(([targetElement, minimumCount]) => {
        const actualCount = Number(targetSummary[targetElement] || 0) || 0;

        if (actualCount < minimumCount) {
            throw new Error(`Expected at least ${minimumCount} banked product photos for ${targetElement}, received ${actualCount}.`);
        }
    });

    return targetSummary;
}

async function main() {
    const entryMap = new Map();

    for (const queryDefinition of QUERY_DEFINITIONS) {
        const products = await fetchQueryProducts(queryDefinition);

        products.forEach((product) => {
            const nextEntry = createBankEntry(product, queryDefinition);

            if (!nextEntry) {
                return;
            }

            const existingEntry = entryMap.get(nextEntry.code);
            entryMap.set(nextEntry.code, existingEntry ? mergeBankEntry(existingEntry, nextEntry) : nextEntry);
        });
    }

    const entries = Array.from(entryMap.values())
        .sort((left, right) => {
            const leftTarget = String(left?.targetElements?.[0] || "");
            const rightTarget = String(right?.targetElements?.[0] || "");

            if (leftTarget !== rightTarget) {
                return leftTarget.localeCompare(rightTarget, "en", { sensitivity: "base" });
            }

            return String(left?.title || "").localeCompare(String(right?.title || ""), "en", { sensitivity: "base" });
        });

    if (entries.length < TARGET_MINIMUM_COUNT) {
        throw new Error(`Expected at least ${TARGET_MINIMUM_COUNT} banked product photos, received ${entries.length}.`);
    }

    const targetSummary = validateTargetMinimums(entries);

    const output = [
        `export const PRODUCT_IMAGE_BANK_GENERATED_AT = ${JSON.stringify(new Date().toISOString())};`,
        `export const PRODUCT_IMAGE_BANK_SOURCE = ${JSON.stringify("Home Depot Canada search API")};`,
        `export const PRODUCT_IMAGE_BANK_QUERY_COUNT = ${QUERY_DEFINITIONS.length};`,
        `export const PRODUCT_IMAGE_BANK_TOTAL_COUNT = ${entries.length};`,
        `export const PRODUCT_IMAGE_BANK_TARGET_SUMMARY = ${JSON.stringify(targetSummary, null, 2)};`,
        `export const PRODUCT_IMAGE_BANK = ${JSON.stringify(entries, null, 2)};`
    ].join("\n\n");

    await fs.writeFile(OUTPUT_PATH, `${output}\n`, "utf8");

    console.log(`Wrote ${entries.length} banked product photos to ${OUTPUT_PATH}`);
    console.log(JSON.stringify(targetSummary, null, 2));
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});