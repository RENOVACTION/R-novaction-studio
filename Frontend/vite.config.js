import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
    plugins: [react()],
    build: {
        cssMinify: "esbuild",
        rollupOptions: {
            output: {
                manualChunks(id) {
                    if (id.includes("node_modules/react")) {
                        return "react-vendor";
                    }

                    if (id.includes("node_modules/three")) {
                        return "three-vendor";
                    }

                    if (id.includes("node_modules/jspdf")) {
                        return "pdf-export";
                    }

                    if (id.includes("src/presentationPdf.js")) {
                        return "pdf-export";
                    }

                    if (id.includes("node_modules/html2canvas")) {
                        return "pdf-export";
                    }

                    if (id.includes("node_modules/sql.js")) {
                        return "pdf-export";
                    }

                    if (id.includes("productImageBank.generated.js")) {
                        return "data-product-images";
                    }

                    if (id.includes("recommendedMerchantImageBank.generated.js")) {
                        return "data-merchant-images";
                    }

                    if (id.includes("src/clientEstimatePresentation.js")) {
                        return "workspace-studio";
                    }

                     if (id.includes("src/components/DesignOptionsSection.jsx")) {
                        return "workspace-design";
                    }

                    if (id.includes("src/components/GenerationWorkspaceSection.jsx")) {
                        return "workspace-generate";
                    }

                    if (id.includes("src/components/StudioWorkspaceSection.jsx")) {
                        return "workspace-studio";
                    }

                    if (id.includes("src/RoomEditor.jsx") || id.includes("src/PlannerRoomScene3D.jsx") || id.includes("src/PhotoPointCloudViewer.jsx")) {
                        return "room-editor";
                    }

                    if (id.includes("src/plannerLayoutIntelligence.js") || id.includes("src/plannerDemoPresets.js")) {
                        return "room-editor";
                    }

                    if (id.includes("src/promptPolicy.js") || id.includes("src/conceptDirections.js") || id.includes("src/dominantDesignBrief.js") || id.includes("src/conceptProfileBakeoff")) {
                        return "workspace-generate";
                    }

                    if (id.includes("src/targetedScopeBenchmarks.js") || id.includes("src/targetedEstimatePrecision.js") || id.includes("src/supportMaterialBenchmarks.js") || id.includes("src/estimateMeasurementSanity.js") || id.includes("src/estimateSnapshots.js") || id.includes("src/submissionMeasurementGrounding.js")) {
                        return "estimate-engine";
                    }

                    if (id.includes("src/materialBoardRules.js") || id.includes("src/tileRules.js") || id.includes("src/countertopRules.js") || id.includes("src/compactKitchenetteRules.js")) {
                        return "material-rules";
                    }

                    if (id.includes("src/comparableCatalog.js") || id.includes("src/recommendationRules.js") || id.includes("src/recommendationAnalytics.js") || id.includes("src/productGuidanceRules.js") || id.includes("src/quebecMerchantDirectory.js")) {
                        return "merchant-engine";
                    }

                    if (id.includes("src/components/BuyCreditsScreen.jsx")) {
                        return "buy-credits";
                    }
                }
            }
        }
    },
    server: {
        host: "0.0.0.0",
        port: 5173,
        open: true
    },
    test: {
        environment: "node",
        include: ["src/**/*.test.{js,jsx}"],
        globals: true,
        hookTimeout: 30000
    }
});