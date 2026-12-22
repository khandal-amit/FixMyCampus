const mongoose = require("mongoose");

const auditLogSchema = new mongoose.Schema(
    {
        issue: { type: mongoose.Schema.Types.ObjectId, ref: "Issue", required: true, index: true },
        performedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        actorType: { type: String, enum: ["user", "system"], default: "user" },
        action: {
            type: String,
            enum: ["created", "assigned", "status_changed", "priority_confirmed", "resolved", "closed", "reopened", "rejected", "escalated", "merged"],
            required: true
        },
        previousStatus: { type: String, default: null },
        newStatus: { type: String, default: null },
        details: { type: String, default: null, maxlength: 2000 }
    },
    { timestamps: true }
);

auditLogSchema.index({ issue: 1, createdAt: 1 });

module.exports = mongoose.model("AuditLog", auditLogSchema);
