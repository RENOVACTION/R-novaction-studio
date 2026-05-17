const express = require("express");

const {
	generateDesignImage,
	getAIInfo,
	getEstimateRealJobCatalog,
	exportProviderBillingLedger,
	exportProviderBillingInvoiceBatches,
	getProviderBillingLedger,
	importProviderBillingInvoiceBatchController,
	inpaintDesignImage,
	editGeneratedImage,
	askDesignAdvisor,
	analyzeReferencePhoto,
	reconstructPhoto3D,
	localizeTargetElement,
	segmentRoomElement,
	analyzeProductReference,
	getProductReferencePreview,
	proxyProductImage,
	analyzeGeneratedMaterialBoard,
	compareOriginalAndGeneratedPhotos,
	analyzeRenovationSubmission,
	reconcileProviderBillingLedger,
	reviewEstimateRealJobRecord,
	captureAcceptedSubmissionRealJobRecord,
	renderPlanAsPhoto,
	searchMerchantProducts,
	generatePlanFromPrompt
} = require("../controllers/aiController");
const { requireCredits } = require("../services/creditService");

const router = express.Router();

router.get("/info", getAIInfo);
router.get("/estimate-real-jobs", getEstimateRealJobCatalog);
router.post("/estimate-real-jobs/review", reviewEstimateRealJobRecord);
router.post("/estimate-real-jobs/capture", captureAcceptedSubmissionRealJobRecord);
router.get("/provider-billing-ledger", getProviderBillingLedger);
router.get("/provider-billing-ledger/export", exportProviderBillingLedger);
router.get("/provider-billing-ledger/invoices/export", exportProviderBillingInvoiceBatches);
router.post("/provider-billing-ledger/import-batch", importProviderBillingInvoiceBatchController);
router.post("/provider-billing-ledger/reconcile", reconcileProviderBillingLedger);
router.post("/generate", requireCredits, generateDesignImage);
router.post("/inpaint", requireCredits, inpaintDesignImage);
router.post("/edit", requireCredits, editGeneratedImage);
router.post("/analyze-photo", analyzeReferencePhoto);
router.post("/reconstruct-photo-3d", reconstructPhoto3D);
router.post("/localize-target", localizeTargetElement);
router.post("/segment-room", segmentRoomElement);
router.post("/analyze-product-reference", analyzeProductReference);
router.get("/product-reference-preview", getProductReferencePreview);
router.get("/product-image-proxy", proxyProductImage);
router.post("/material-board", analyzeGeneratedMaterialBoard);
router.post("/compare-photos", compareOriginalAndGeneratedPhotos);
router.post("/renovation-submission", analyzeRenovationSubmission);
router.post("/render-plan-3d", requireCredits, renderPlanAsPhoto);
router.post("/advisor", askDesignAdvisor);
router.post("/merchant-product-search", searchMerchantProducts);
router.post("/generate-plan", generatePlanFromPrompt);

module.exports = router;