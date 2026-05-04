const express = require("express");
const router = express.Router();
const { realityCheck } = require("../controllers/realityController");
const { protect } = require("../middleware/authMiddleware");

router.post("/check", protect, realityCheck);

module.exports = router;