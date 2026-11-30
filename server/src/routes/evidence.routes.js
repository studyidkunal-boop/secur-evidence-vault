const express = require('express');
const router = express.Router();
const multer = require('multer');
const evidenceController = require('../controllers/evidence.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');

// Configure Multer with memoryStorage (buffers kept in RAM for direct SHA-256 & cloud upload)
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: {
    fileSize: 100 * 1024 * 1024, // 100 Megabytes per file
    files: 100, // Support large batches of crime scene exhibits (up to 100 files)
    fieldSize: 10 * 1024 * 1024, // 10MB limit for text fields
  },
});

// Middleware supporting multiple evidence files ('files', 'file', or any form field)
const uploadEvidenceMiddleware = (req, res, next) => {
  upload.any()(req, res, (err) => {
    if (err) {
      console.error('[Multer Error during evidence upload]:', err);
      if (err.code === 'LIMIT_FILE_COUNT') {
        return res.status(400).json({
          success: false,
          error: 'Exceeded maximum batch limit of 100 exhibits per seizure.',
        });
      }
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          success: false,
          error: 'One or more evidence files exceed the 100MB limit.',
        });
      }
      return res.status(400).json({
        success: false,
        error: `File upload parsing error: ${err.message}`,
      });
    }

    // Deduplicate exhibits in case client sent both 'files' array and 'file' single-fallback
    const rawFiles = Array.isArray(req.files) ? req.files : [];
    const uniqueFiles = [];
    const seenSignatures = new Set();

    for (const f of rawFiles) {
      const sig = `${f.originalname}_${f.size}`;
      if (!seenSignatures.has(sig)) {
        seenSignatures.add(sig);
        uniqueFiles.push(f);
      }
    }

    req.files = uniqueFiles;
    next();
  });
};

// 1. Upload evidence file(s) (Inspector only - supports upload.array('files', 20) & single file)
router.post(
  '/upload',
  authenticate,
  authorize(['INSPECTOR']),
  uploadEvidenceMiddleware,
  evidenceController.uploadEvidence
);

// 2. Retrieve evidence uploaded by logged-in Inspector
router.get(
  '/my-evidence',
  authenticate,
  authorize(['INSPECTOR']),
  evidenceController.getMyEvidence
);

// 3. List all pending / approved / rejected evidence (DCP & Judge)
router.get(
  '/',
  authenticate,
  authorize(['DCP', 'JUDGE']),
  evidenceController.getAllEvidenceForDCP
);

// 4. Retrieve specific evidence by ID (RBAC & ownership checked in controller)
router.get(
  '/:id',
  authenticate,
  authorize(['INSPECTOR', 'DCP', 'JUDGE']),
  evidenceController.getEvidenceById
);

// 5. Review evidence decision - Approve or Reject with remarks (DCP only)
router.patch(
  '/:id/review',
  authenticate,
  authorize(['DCP']),
  evidenceController.reviewEvidence
);

router.post(
  '/:id/review',
  authenticate,
  authorize(['DCP']),
  evidenceController.reviewEvidence
);

// 6. Cryptographic Verification Engine (Re-hash & compare against DB hash)
router.get(
  '/:id/verify',
  authenticate,
  authorize(['INSPECTOR', 'DCP', 'JUDGE']),
  evidenceController.verifyEvidenceHash
);

router.post(
  '/:id/verify',
  authenticate,
  authorize(['INSPECTOR', 'DCP', 'JUDGE']),
  evidenceController.verifyEvidenceHash
);

// 7. Verify External Copy against Sealed Vault Hash
router.post(
  '/:id/verify-external',
  authenticate,
  authorize(['INSPECTOR', 'DCP', 'JUDGE']),
  upload.single('file'),
  evidenceController.verifyExternalCopy
);

// 8. Read-Only Streaming Viewer with Text Watermark (Judge & DCP)
router.get(
  '/:id/stream',
  authenticate,
  authorize(['INSPECTOR', 'DCP', 'JUDGE']),
  evidenceController.streamEvidence
);

router.get(
  '/:id/view',
  authenticate,
  authorize(['INSPECTOR', 'DCP', 'JUDGE']),
  evidenceController.streamEvidence
);

// 9. Structured Readable Content & Forensic Inspection (Judge & DCP)
router.get(
  '/:id/content',
  authenticate,
  authorize(['INSPECTOR', 'DCP', 'JUDGE']),
  evidenceController.getEvidenceContent
);

// 10. Visual Audit Chain Timeline (Join audit_logs with users)
router.get(
  '/:id/audit-logs',
  authenticate,
  authorize(['INSPECTOR', 'DCP', 'JUDGE']),
  evidenceController.getEvidenceAuditLogs
);

// 11. Generate Section 65B Indian Evidence Act Court Admissibility Certificate PDF
router.get(
  '/:id/report',
  authenticate,
  authorize(['INSPECTOR', 'DCP', 'JUDGE']),
  evidenceController.generate65BCourtReport
);

module.exports = router;

