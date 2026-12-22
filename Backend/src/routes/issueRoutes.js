const express = require("express");
const protect = require("../middleware/authMiddleware");
const authorize = require("../middleware/roleMiddleware");
const upload = require("../middleware/uploadMiddleware");
const controller = require("../controllers/issueController");

const router = express.Router();

router.post("/", protect, authorize("reporter"), upload.single("image"), controller.createIssue);
router.post("/classify", protect, authorize("reporter", "staff", "supervisor", "admin"), controller.classifyOnly);
router.post("/check-duplicate", protect, authorize("supervisor", "admin"), controller.checkDuplicate);
router.get("/mine", protect, authorize("reporter"), controller.getMyIssues);
router.get("/assigned", protect, authorize("staff"), controller.getAssignedIssues);
router.get("/queue", protect, authorize("staff", "supervisor", "admin"), controller.getQueue);
router.get("/", protect, authorize("reporter", "staff", "supervisor", "admin"), controller.getIssues);
router.patch("/:id/priority", protect, authorize("supervisor", "admin"), controller.confirmIssuePriority);
router.patch("/:id/assign", protect, authorize("supervisor", "admin"), controller.assignIssue);
router.patch("/:id/status", protect, authorize("staff", "supervisor", "admin"), controller.updateIssueStatus);
router.get("/:id/duplicate-candidates", protect, authorize("admin", "supervisor"), controller.getDuplicateCandidates);
router.patch("/:id/merge", protect, authorize("admin", "supervisor"), controller.mergeIssue);
router.patch("/:id/close", protect, authorize("supervisor", "admin"), controller.closeIssue);
router.get("/:id/recommend-staff", protect, authorize("supervisor", "admin"), controller.getAssignmentRecommendation);
router.get("/:id/merged-original", protect, authorize("reporter"), controller.getMergedOriginalIssue);
router.get("/:id/audit-log", protect, authorize("reporter", "staff", "supervisor", "admin"), controller.getIssueAuditHistory);
router.get("/:id/audit", protect, authorize("reporter", "staff", "supervisor", "admin"), controller.getIssueAuditHistory);

module.exports = router;
