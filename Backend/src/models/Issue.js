const mongoose = require("mongoose");

const issueSchema = new mongoose.Schema(
    {
        title: { type: String, required: true, trim: true, maxlength: 150 },
        description: { type: String, required: true, trim: true, maxlength: 2000 },
        category: {
            type: String,
            enum: ["electrical", "plumbing", "cleaning", "internet", "furniture"],
            required: true,
            index: true
        },
        priority: {
            type: String,
            enum: ["low", "medium", "high", "critical"],
            default: "medium",
            index: true
        },
        aiCategory: String,
        priorityConfirmed: { type: Boolean, default: false, index: true },
        priorityConfirmedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        priorityConfirmedAt: { type: Date, default: null },
        aiPriority: String,
        aiConfidence: { type: Number, min: 0, max: 1 },
        embedding: { type: [Number], select: false },
        duplicateOf: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Issue",
            default: null,
            index: true
        },
        mergedIntoIssueId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Issue",
            default: null,
            index: true
        },
        status: {
            type: String,
            enum: ["reported", "assigned", "in_progress", "resolved", "closed", "rejected", "merged"],
            default: "reported",
            index: true
        },
        location: { type: String, required: true, trim: true, maxlength: 200, index: true },
        image: { type: String, default: null },
        reportedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
        assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
        escalatedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        assignedAt: { type: Date, default: null },
        resolvedAt: { type: Date, default: null },
        closedAt: { type: Date, default: null },
        resolutionNote: { type: String, default: null, maxlength: 2000 },
        slaDeadline: { type: Date, default: null, index: true },
        escalationDeadline: { type: Date, default: null, index: true },
        escalationLevel: { type: Number, enum: [0, 1, 2], default: 0 },
        escalationIntervalHours: { type: Number, min: 1, max: 720, default: null },
        maxEscalationLevel: { type: Number, enum: [1, 2], default: 2 },
        nextEscalationDeadline: { type: Date, default: null, index: true },
        isEscalated: { type: Boolean, default: false, index: true },
        slaBreached: { type: Boolean, default: false, index: true },
        appliedRule: { type: mongoose.Schema.Types.ObjectId, ref: "Rule", default: null }
    },
    { timestamps: true }
);

issueSchema.index({ status: 1, category: 1, createdAt: -1 });
issueSchema.index({ assignedTo: 1, status: 1 });
issueSchema.index({ location: 1, category: 1, createdAt: -1 });
issueSchema.index({ status: 1, slaDeadline: 1, slaBreached: 1 });
issueSchema.index({ status: 1, escalationLevel: 1, escalationDeadline: 1 });

module.exports = mongoose.model("Issue", issueSchema);
