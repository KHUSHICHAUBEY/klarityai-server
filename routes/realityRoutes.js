const express = require("express");
const router = express.Router();
const {
  realityCheck,
  getRealityHistory,
  getRealityCheck,
} = require("../controllers/realityController");
const { protect } = require("../middleware/authMiddleware");

router.post("/check", protect, realityCheck);
router.get("/history", protect, getRealityHistory); // ← must be before /:id
router.get("/:id", protect, getRealityCheck);       // ← this was catching /history

module.exports = router;