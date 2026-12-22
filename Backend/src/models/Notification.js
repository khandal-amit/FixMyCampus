const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema(
    {
        recipient: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
        issue: { type: mongoose.Schema.Types.ObjectId, ref: "Issue", default: null, index: true },
        type: {
            type: String,
            enum: ["issue_assigned", "issue_escalated", "sla_breached", "issue_resolved", "issue_closed", "issue_merged"],
            required: true
        },
        title: { type: String, required: true, maxlength: 150 },
        message: { type: String, required: true, maxlength: 1000 },
        isRead: { type: Boolean, default: false, index: true }
    },
    { timestamps: true }
);

notificationSchema.index({ recipient: 1, isRead: 1, createdAt: -1 });

module.exports = mongoose.model("Notification", notificationSchema);
