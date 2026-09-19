const mongoose = require("mongoose");

const ruleSchema = new mongoose.Schema(
    {
        name: { type: String, required: true, trim: true, maxlength: 100 },
        category: {
            type: String,
            enum: ["electrical", "plumbing", "cleaning", "internet", "furniture", null],
            default: null
        },
        priority: {
            type: String,
            enum: ["low", "medium", "high", "critical", null],
            default: null
        },
        slaHours: { type: Number, required: true, min: 1, max: 720 },
        escalationAfterHours: { type: Number, required: true, min: 1, max: 720 },
        escalationLevel: { type: Number, default: 1, min: 1, max: 2 },
        isActive: { type: Boolean, default: true, index: true },
        createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }
    },
    { timestamps: true }
);

ruleSchema.index({ isActive: 1, category: 1, priority: 1 });

module.exports = mongoose.model("Rule", ruleSchema);
