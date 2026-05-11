const mongoose = require("mongoose");

const realityCheckSchema = new mongoose.Schema(
  {
    situation: { type: String, required: true, trim: true },
    result: { type: String, required: true },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("RealityCheck", realityCheckSchema);