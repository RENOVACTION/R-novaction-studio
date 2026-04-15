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
	analyzeProductReference,
	getProductReferencePreview,
	proxyProductImage,
	analyzeGeneratedMaterialBoard,
	compareOriginalAndGeneratedPhotos,
	analyzeRenovationSubmission,
	reconcileProviderBillingLedger,
	reviewEstimateRealJobRecord
} = require("../controllers/aiController");
const { requireCredits } = require("../services/creditService");

const router = express.Router();

router.get("/info", getAIInfo);
router.get("/estimate-real-jobs", getEstimateRealJobCatalog);
router.post("/estimate-real-jobs/review", reviewEstimateRealJobRecord);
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
router.post("/analyze-product-reference", analyzeProductReference);
router.get("/product-reference-preview", getProductReferencePreview);
router.get("/product-image-proxy", proxyProductImage);
router.post("/material-board", analyzeGeneratedMaterialBoard);
router.post("/compare-photos", compareOriginalAndGeneratedPhotos);
router.post("/renovation-submission", analyzeRenovationSubmission);
router.post("/advisor", askDesignAdvisor);

module.exports = router;