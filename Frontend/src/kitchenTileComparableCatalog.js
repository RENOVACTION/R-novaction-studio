function normalizeForMatching(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
}

function createHomeDepotSupplierEntry(title, href, note = "Fiche produit marchande Home Depot Canada") {
    return {
        title,
        supplierName: "Home Depot Canada",
        href,
        price: 0,
        note
    };
}

const KITCHEN_BACKSPLASH_COMPARABLES = {
    metroWhite: [
        createHomeDepotSupplierEntry(
            "Anatolia 3-inch x 6-inch Metro White Gloss Wall Tile",
            "https://www.homedepot.ca/product/anatolia-3-inch-x-6-inch-metro-white-gloss-wall-tile/1001072116"
        ),
        createHomeDepotSupplierEntry(
            "Anatolia 2-inch x 4-inch Metro White Subway Brick Gloss Porcelain Mosaic Tile",
            "https://www.homedepot.ca/product/anatolia-2-inch-x-4-inch-metro-white-subway-brick-gloss-porcelain-mosaic-tile-7-64-sq-ft-case-/1001072423"
        ),
        createHomeDepotSupplierEntry(
            "Anatolia 3-inch x 12-inch Artisan White Matte Pressed Wall Tile",
            "https://www.homedepot.ca/product/anatolia-3-inch-x-12-inch-artisan-white-matte-pressed-wall-tile-10-66-sq-ft-case-/1001689759"
        )
    ],
    metroBlack: [
        createHomeDepotSupplierEntry(
            "Merola Tile Crown Heights Beveled Matte Black 3-inch x 6-inch Ceramic Wall Tile",
            "https://www.homedepot.ca/product/merola-tile-crown-heights-beveled-matte-black-3-inch-x-6-inch-ceramic-wall-tile-5-72-sq-ft-case-/1001568831"
        ),
        createHomeDepotSupplierEntry(
            "Merola Tile Castillo Matte Black 3-inch x 12-inch Ceramic Wall Tile",
            "https://www.homedepot.ca/product/merola-tile-castillo-matte-black-3-inch-x-12-inch-ceramic-wall-tile-5-72-sq-ft-case-/1001794013"
        ),
        createHomeDepotSupplierEntry(
            "Merola Tile Chester Nero 3-inch x 12-inch Ceramic Wall Tile",
            "https://www.homedepot.ca/product/merola-tile-chester-nero-3-inch-x-12-inch-ceramic-wall-tile-5-72-sq-ft-case-/1001290123"
        )
    ],
    hexagon: [
        createHomeDepotSupplierEntry(
            "Anatolia 4-inch Metro White Matte Hexagon Porcelain Mosaic Tile",
            "https://www.homedepot.ca/product/anatolia-4-inch-metro-white-matte-hexagon-porcelain-mosaic-tile/1001072124"
        ),
        createHomeDepotSupplierEntry(
            "Anatolia 2-inch Metro White Hexagon Matte Porcelain Mosaic Tile",
            "https://www.homedepot.ca/product/anatolia-2-inch-metro-white-hexagon-matte-porcelain-mosaic-tile-9-47-sq-ft-case-/1001072422"
        ),
        createHomeDepotSupplierEntry(
            "MSI Matrix White Hexagon Polished Porcelain Mesh-Mounted Mosaic Tile",
            "https://www.homedepot.ca/product/msi-stone-ulc-matrix-white-hexagon-12-in-x-12-in-x-10-mm-polished-porcelain-mesh-mounted-mosaic-tile/1001613158"
        )
    ],
    slabLook: [
        createHomeDepotSupplierEntry(
            "Anatolia 24-inch x 48-inch Vera Carrara Polished Rectified Marble-Look Porcelain Floor and Wall Tile",
            "https://www.homedepot.ca/product/anatolia-24-inch-x-48-inch-vera-carrara-polished-rectified-marble-look-porcelain-floor-and-wall-tile/1001687456"
        ),
        createHomeDepotSupplierEntry(
            "MSI Durban Grey 24-in x 48-in Matte Porcelain Floor and Wall Tile",
            "https://www.homedepot.ca/product/msi-stone-ulc-durban-grey-24-in-x-48-in-matte-porcelain-floor-and-wall-tile-16-sq-ft-case-/1001903805"
        ),
        createHomeDepotSupplierEntry(
            "MSI Brighton Grey 24-in x 48-in Matte Porcelain Floor and Wall Tile",
            "https://www.homedepot.ca/product/msi-stone-ulc-brighton-grey-24-in-x-48-in-matte-porcelain-floor-and-wall-tile-16-sq-ft-case-/1001903797"
        )
    ],
    glass: [
        createHomeDepotSupplierEntry(
            "Anatolia 2x6 Glass Brick Mosaics in Arctic Snow",
            "https://www.homedepot.ca/product/anatolia-2x6-glass-brick-mosaics-in-arctic-snow/1001017261"
        ),
        createHomeDepotSupplierEntry(
            "Jeffrey Court Super White 4-inch x 12-inch Glass Wall Tile",
            "https://www.homedepot.ca/product/jeffrey-court-super-white-4-inch-x-12-inch-glass-wall-tile-3-pack-/1001043206"
        ),
        createHomeDepotSupplierEntry(
            "Anatolia Arctic Metro 2-inch x 6-inch Brick Glass Mosaic",
            "https://www.homedepot.ca/product/anatolia-arctic-metro-2-inch-x-6-inch-brick-glass-mosaic-10-sq-ft-case-/1001517011"
        )
    ],
    zellige: [
        createHomeDepotSupplierEntry(
            "Daltile Zellige Neo Gesso Glossy 4 in. x 4 in. Glazed Ceramic Undulated Wall Tile",
            "https://www.homedepot.ca/product/dal-tile-zellige-neo-gesso-glossy-4-in-x-4-in-glazed-ceramic-undulated-wall-tile-5-67-sq-ft-case-/1001929819"
        ),
        createHomeDepotSupplierEntry(
            "Daltile Zellige Neo Lana Glossy 4 in. x 4 in. Glazed Ceramic Undulated Wall Tile",
            "https://www.homedepot.ca/product/dal-tile-zellige-neo-lana-glossy-4-in-x-4-in-glazed-ceramic-undulated-wall-tile-5-67-sq-ft-case-/1001929818"
        ),
        createHomeDepotSupplierEntry(
            "Daltile Zellige Neo Bosco Glossy 4 in. x 4 in. Glazed Ceramic Undulated Wall Tile",
            "https://www.homedepot.ca/product/dal-tile-zellige-neo-bosco-glossy-4-in-x-4-in-glazed-ceramic-undulated-wall-tile-5-67-sq-ft-case-/1001929816"
        )
    ],
    chevron: [
        createHomeDepotSupplierEntry(
            "Anatolia 1-inch x 3-inch Metro White Herringbone Gloss Porcelain Mosaic Tile",
            "https://www.homedepot.ca/product/anatolia-1-inch-x-3-inch-metro-white-herringbone-gloss-porcelain-mosaic-tile/1001601443"
        ),
        createHomeDepotSupplierEntry(
            "Anatolia 2-inch x 6-inch Soho Canvas White Herringbone Matte Porcelain Mosaic Tile",
            "https://www.homedepot.ca/product/anatolia-2-inch-x-6-inch-soho-canvas-white-herringbone-matte-porcelain-mosaic-tile-9-47-sq-ft-case-/1001765978"
        ),
        createHomeDepotSupplierEntry(
            "Jeffrey Court Steamboat White Herringbone Marble Stone Mosaic Tile",
            "https://www.homedepot.ca/product/jeffrey-court-steamboat-white-herringbone-10-inch-x-11-inch-x-6-mm-marble-stone-mosaic-tile/1001154484"
        )
    ],
    naturalStone: [
        createHomeDepotSupplierEntry(
            "Anatolia Avaline 18-inch x 18-inch Filled Honed Ivory Travertine Tile",
            "https://www.homedepot.ca/product/anatolia-avaline-18-inch-x-18-inch-filled-honed-ivory-travertine-tile-9-sq-ft-case-/1001517315"
        ),
        createHomeDepotSupplierEntry(
            "Anatolia 12-inch x 24-inch Filled and Honed Tile in Ivory Travertine",
            "https://www.homedepot.ca/product/anatolia-12-inch-x-24-inch-filled-and-honed-tile-in-ivory-travertine-8-sq-ft-case-/1000690642"
        ),
        createHomeDepotSupplierEntry(
            "Anatolia Avaline 2-inch x 4-inch Filled Honed Travertine Mosaic",
            "https://www.homedepot.ca/product/anatolia-avaline-2-inch-x-4-inch-filled-honed-travertine-mosaic-10-sq-ft-case-/1001517314"
        )
    ]
};

const KITCHEN_FLOOR_COMPARABLES = {
    largeFormat: [
        createHomeDepotSupplierEntry(
            "Anatolia 24-inch x 48-inch Vera Carrara Polished Rectified Marble-Look Porcelain Floor and Wall Tile",
            "https://www.homedepot.ca/product/anatolia-24-inch-x-48-inch-vera-carrara-polished-rectified-marble-look-porcelain-floor-and-wall-tile/1001687456"
        ),
        createHomeDepotSupplierEntry(
            "MSI Durban Grey 24-in x 48-in Matte Porcelain Floor and Wall Tile",
            "https://www.homedepot.ca/product/msi-stone-ulc-durban-grey-24-in-x-48-in-matte-porcelain-floor-and-wall-tile-16-sq-ft-case-/1001903805"
        ),
        createHomeDepotSupplierEntry(
            "MSI Brighton Grey 24-in x 48-in Matte Porcelain Floor and Wall Tile",
            "https://www.homedepot.ca/product/msi-stone-ulc-brighton-grey-24-in-x-48-in-matte-porcelain-floor-and-wall-tile-16-sq-ft-case-/1001903797"
        )
    ],
    stoneLook: [
        createHomeDepotSupplierEntry(
            "Anatolia 12-inch x 24-inch Lumino Ivory Matte Pressed Glazed Porcelain Tile",
            "https://www.homedepot.ca/product/anatolia-12-inch-x-24-inch-lumino-ivory-matte-pressed-glazed-porcelain-tile-15-5-sq-ft-case-/1001944199"
        ),
        createHomeDepotSupplierEntry(
            "Anatolia 13-inch x 13-inch Lumino Ivory Matte Pressed Glazed Porcelain Tile",
            "https://www.homedepot.ca/product/anatolia-13-inch-x-13-inch-lumino-ivory-matte-pressed-glazed-porcelain-tile-12-92-sq-ft-case-/1001944215"
        ),
        createHomeDepotSupplierEntry(
            "Anatolia 12-inch x 24-inch Station Ivory Matte Rectified Color Body Porcelain Tile",
            "https://www.homedepot.ca/product/anatolia-12-inch-x-24-inch-station-ivory-matte-rectified-color-body-porcelain-tile-15-5-sq-ft-case-/1001796861"
        )
    ],
    travertine: [
        createHomeDepotSupplierEntry(
            "Anatolia Avaline 18-inch x 18-inch Filled Honed Ivory Travertine Tile",
            "https://www.homedepot.ca/product/anatolia-avaline-18-inch-x-18-inch-filled-honed-ivory-travertine-tile-9-sq-ft-case-/1001517315"
        ),
        createHomeDepotSupplierEntry(
            "Anatolia 12-inch x 24-inch Filled and Honed Tile in Ivory Travertine",
            "https://www.homedepot.ca/product/anatolia-12-inch-x-24-inch-filled-and-honed-tile-in-ivory-travertine-8-sq-ft-case-/1000690642"
        ),
        createHomeDepotSupplierEntry(
            "Anatolia 12-inch x 12-inch Filled and Honed Tile in Ivory Travertine",
            "https://www.homedepot.ca/product/anatolia-12-inch-x-12-inch-filled-and-honed-tile-in-ivory-travertine/1000690640"
        )
    ],
    terrazzo: [
        createHomeDepotSupplierEntry(
            "Modamo Barreta Terrazzo Matte Light Grey 26-inch x 26-inch Porcelain Floor and Wall Tile",
            "https://www.homedepot.ca/product/modamo-barreta-terrazzo-matte-light-grey-26-inch-x-26-inch-porcelain-floor-wall-tile-14-10-sq-ft-case-/1001768990"
        ),
        createHomeDepotSupplierEntry(
            "Grizzly Surfaces Modern Terrazzo White Matte 12-inch x 24-inch Tile",
            "https://www.homedepot.ca/product/grizzly-surfaces-modern-terrazzo-white-matte-12-inch-x-24-inch-x-8mm-11-63-sq-ft-case-/1001901427"
        ),
        createHomeDepotSupplierEntry(
            "Modamo Barreta Terrazzo Matte White 10-inch Hexagon Porcelain Floor Wall Tile",
            "https://www.homedepot.ca/product/modamo-barreta-terrazzo-matte-white-10-inch-hexagon-porcelain-floor-wall-tile-11-19-sq-ft-case-/1001768995"
        )
    ],
    concrete: [
        createHomeDepotSupplierEntry(
            "MSI Durban Grey 24-in x 48-in Matte Porcelain Floor and Wall Tile",
            "https://www.homedepot.ca/product/msi-stone-ulc-durban-grey-24-in-x-48-in-matte-porcelain-floor-and-wall-tile-16-sq-ft-case-/1001903805"
        ),
        createHomeDepotSupplierEntry(
            "Anatolia 12-inch x 24-inch Lumino Carbon Matte Pressed Glazed Porcelain Tile",
            "https://www.homedepot.ca/product/anatolia-12-inch-x-24-inch-lumino-carbon-matte-pressed-glazed-porcelain-tile-15-5-sq-ft-case-/1001944201"
        ),
        createHomeDepotSupplierEntry(
            "MSI Brighton Grey 24-in x 48-in Matte Porcelain Floor and Wall Tile",
            "https://www.homedepot.ca/product/msi-stone-ulc-brighton-grey-24-in-x-48-in-matte-porcelain-floor-and-wall-tile-16-sq-ft-case-/1001903797"
        )
    ],
    default: []
};

export function getKitchenTileComparableEntries(targetElement, roomSelections = {}) {
    if (targetElement === "Dosseret") {
        const normalizedSelection = normalizeForMatching([
            roomSelections?.Dosserets,
            roomSelections?.Dosseret,
            roomSelections?.["Tuiles murales - format"],
            roomSelections?.["Couleur tuiles murales"]
        ].filter(Boolean).join(" "));

        if (normalizedSelection.includes("metro noir") || normalizedSelection.includes("metre noir") || normalizedSelection.includes("métro noir")) {
            return KITCHEN_BACKSPLASH_COMPARABLES.metroBlack;
        }

        if (normalizedSelection.includes("hex")) {
            return KITCHEN_BACKSPLASH_COMPARABLES.hexagon;
        }

        if (normalizedSelection.includes("verre") || normalizedSelection.includes("glass")) {
            return KITCHEN_BACKSPLASH_COMPARABLES.glass;
        }

        if (normalizedSelection.includes("zellige")) {
            return KITCHEN_BACKSPLASH_COMPARABLES.zellige;
        }

        if (normalizedSelection.includes("chevron")) {
            return KITCHEN_BACKSPLASH_COMPARABLES.chevron;
        }

        if (normalizedSelection.includes("travertin") || normalizedSelection.includes("pierre naturelle") || normalizedSelection.includes("pierre")) {
            return KITCHEN_BACKSPLASH_COMPARABLES.naturalStone;
        }

        if (normalizedSelection.includes("grand format") || normalizedSelection.includes("quartz assorti") || normalizedSelection.includes("pleine hauteur")) {
            return KITCHEN_BACKSPLASH_COMPARABLES.slabLook;
        }

        return KITCHEN_BACKSPLASH_COMPARABLES.metroWhite;
    }

    if (targetElement === "Plancher") {
        const normalizedSelection = normalizeForMatching([
            roomSelections?.Plancher,
            roomSelections?.["Tuiles de sol - format"],
            roomSelections?.["Couleur tuiles de sol"]
        ].filter(Boolean).join(" "));

        if (normalizedSelection.includes("travertin")) {
            return KITCHEN_FLOOR_COMPARABLES.travertine;
        }

        if (normalizedSelection.includes("terrazzo")) {
            return KITCHEN_FLOOR_COMPARABLES.terrazzo;
        }

        if (normalizedSelection.includes("beton") || normalizedSelection.includes("béton")) {
            return KITCHEN_FLOOR_COMPARABLES.concrete;
        }

        if (normalizedSelection.includes("grand format") || normalizedSelection.includes("porcelaine")) {
            return KITCHEN_FLOOR_COMPARABLES.largeFormat;
        }

        if (normalizedSelection.includes("effet pierre") || normalizedSelection.includes("pierre")) {
            return KITCHEN_FLOOR_COMPARABLES.stoneLook;
        }

        return KITCHEN_FLOOR_COMPARABLES.default;
    }

    return [];
}