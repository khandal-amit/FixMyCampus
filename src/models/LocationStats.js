const mongoose = require("mongoose");

const locationStatsSchema = new mongoose.Schema(
    {
        location: { type: String, required: true, trim: true },
        category: { type: String, required: true },
        rollingWindowCount: { type: Number, default: 0 },
        historicalBaselineAvg: { type: Number, default: 0 },
        anomalyScore: { type: Number, default: 0 },
        isHotspot: { type: Boolean, default: false, index: true },
        computedAt: { type: Date, default: Date.now }
    },
    { timestamps: true }
);

locationStatsSchema.index({ location: 1, category: 1 }, { unique: true });

module.exports = mongoose.model("LocationStats", locationStatsSchema);
