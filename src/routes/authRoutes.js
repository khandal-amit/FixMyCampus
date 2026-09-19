const express = require("express");
const protect = require("../middleware/authMiddleware");
const authorize = require("../middleware/roleMiddleware");
const { registerUser, loginUser, getProfile, changePassword, forgotPassword, resetPassword } = require("../controllers/authController");

const router = express.Router();
router.post("/register", registerUser);
router.post("/login", loginUser);
router.get("/profile", protect, getProfile);
router.put("/change-password", protect, changePassword);
router.post("/forgot-password", forgotPassword);
router.post("/reset-password/:token", resetPassword);
router.get("/admin-test", protect, authorize("admin"), (req, res) => res.json({ message: "Admin access confirmed" }));
module.exports = router;
