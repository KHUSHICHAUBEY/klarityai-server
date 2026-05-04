const mongoose = require("mongoose");

const messageSchema = new mongoose.Schema({
  side: {
    type: String,
    enum: ["FOR", "AGAINST"],
    required: true,
  },
  round: { type: Number, required: true },
  content: { type: String, required: true },
});

const debateSchema = new mongoose.Schema(
  {
    topic: { type: String, required: true, trim: true },
    tone: {
      type: String,
      enum: ["formal", "casual", "savage"],
      default: "formal",
    },
    messages: [messageSchema],
    forVotes: { type: Number, default: 0 },
    againstVotes: { type: Number, default: 0 },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    status: {
      type: String,
      enum: ["ongoing", "completed"],
      default: "ongoing",
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Debate", debateSchema);