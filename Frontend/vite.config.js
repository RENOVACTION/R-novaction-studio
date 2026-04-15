import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
    plugins: [react()],
    build: {
        cssMinify: "lightningcss",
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
        globals: true
    }
});