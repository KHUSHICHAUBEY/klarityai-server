const express = require("express");
const router = express.Router();
const {
  startDebate,
  voteDebate,
  getHistory,
  getDebate,
  getLeaderboard,
} = require("../controllers/debateController");
const { protect } = require("../middleware/authMiddleware");

router.post("/start", protect, startDebate);
router.post("/vote/:id", protect, voteDebate);
router.get("/history", protect, getHistory);
router.get("/leaderboard", getLeaderboard);
router.get("/:id", getDebate);

module.exports = router;