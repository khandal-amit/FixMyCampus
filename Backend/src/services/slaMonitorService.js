const Issue = require("../models/Issue");
const User = require("../models/User");
const createAuditLog = require("./auditService");
const createNotification = require("./notificationService");

const ACTIVE_STATUSES = ["assigned", "in_progress"];

const hoursToMilliseconds = (hours) => Math.max(1, Number(hours) || 1) * 60 * 60 * 1000;

const isIssueStillActive = async (issueId) => !!(await Issue.exists({
    _id: issueId,
    status: { $in: ACTIVE_STATUSES }
}));

const getActiveAdmin = () => User.findOne({
    role: "admin",
    isActive: true
}).sort({ createdAt: 1 });

const monitorSLA = async () => {
    const now = new Date();
    let supervisorEscalations = 0;
    let adminEscalations = 0;
    let breaches = 0;

    // Level 0: escalate from assigned staff to their supervisor.
    const staffLevelIssues = await Issue.find({
        status: { $in: ACTIVE_STATUSES },
        escalationLevel: 0,
        escalationDeadline: { $ne: null, $lte: now }
    });

    for (const issue of staffLevelIssues) {
        const staff = issue.assignedTo
            ? await User.findById(issue.assignedTo).select("supervisorId role")
            : null;

        const supervisor = staff?.role === "staff" && staff.supervisorId
            ? await User.findOne({
                _id: staff.supervisorId,
                role: "supervisor",
                isActive: true
            }).select("_id")
            : null;

        const maxLevel = issue.maxEscalationLevel === 1 ? 1 : 2;
        const adminFallback = !supervisor ? await getActiveAdmin() : null;
        const recipient = supervisor || adminFallback;

        // Do not consume the escalation if no responsible recipient exists.
        if (!recipient) continue;

        const nextDeadline = maxLevel >= 2 && supervisor
            ? new Date(now.getTime() + hoursToMilliseconds(issue.escalationIntervalHours))
            : null;
        const resultingLevel = supervisor ? 1 : 2;
        const updated = await Issue.findOneAndUpdate(
            {
                _id: issue._id,
                status: { $in: ACTIVE_STATUSES },
                escalationLevel: 0,
                escalationDeadline: { $ne: null, $lte: now }
            },
            {
                $set: {
                    isEscalated: true,
                    escalationLevel: resultingLevel,
                    escalatedTo: recipient._id,
                    escalationDeadline: null,
                    nextEscalationDeadline: nextDeadline
                }
            },
            { returnDocument: "after" }
        );

        if (!updated || !(await isIssueStillActive(issue._id))) continue;

        await createAuditLog({
            issueId: issue._id,
            actorType: "system",
            action: "escalated",
            previousStatus: issue.status,
            newStatus: issue.status,
            details: supervisor
                ? "Automatic SLA escalation from assigned staff to supervisor level"
                : "Automatic SLA escalation routed to admin because no active supervisor was available"
        });

        // Resolution may happen after the atomic escalation claim. Recheck
        // immediately before notifying so resolved/closed issues are skipped.
        if (!(await isIssueStillActive(issue._id))) continue;

        await createNotification({
            recipient: recipient._id,
            issue: issue._id,
            type: "issue_escalated",
            title: supervisor ? "Issue Escalated" : "Issue Escalated to Admin",
            message: supervisor
                ? `Issue "${issue.title}" has been escalated to you because the staff-level SLA was exceeded.`
                : `Issue "${issue.title}" has been routed to admin because no active supervisor was available.`
        });

        if (supervisor) supervisorEscalations++;
        else adminEscalations++;
    }

    // Level 1: only rules configured for two escalation levels reach admin.
    const supervisorLevelIssues = await Issue.find({
        status: { $in: ACTIVE_STATUSES },
        escalationLevel: 1,
        maxEscalationLevel: 2,
        nextEscalationDeadline: { $ne: null, $lte: now }
    });

    for (const issue of supervisorLevelIssues) {
        const admin = await getActiveAdmin();
        if (!admin) continue;

        const updated = await Issue.findOneAndUpdate(
            {
                _id: issue._id,
                status: { $in: ACTIVE_STATUSES },
                escalationLevel: 1,
                maxEscalationLevel: 2,
                nextEscalationDeadline: { $ne: null, $lte: now }
            },
            {
                $set: {
                    escalationLevel: 2,
                    escalatedTo: admin._id,
                    nextEscalationDeadline: null,
                    isEscalated: true
                }
            },
            { returnDocument: "after" }
        );

        if (!updated || !(await isIssueStillActive(issue._id))) continue;

        await createAuditLog({
            issueId: issue._id,
            actorType: "system",
            action: "escalated",
            previousStatus: issue.status,
            newStatus: issue.status,
            details: "Automatic SLA escalation from supervisor level to admin level"
        });

        // Recheck status after claiming escalation and before sending notice.
        if (!(await isIssueStillActive(issue._id))) continue;

        await createNotification({
            recipient: admin._id,
            issue: issue._id,
            type: "issue_escalated",
            title: "Issue Escalated to Admin",
            message: `Issue "${issue.title}" has been escalated to admin because the supervisor-level escalation interval was exceeded.`
        });

        adminEscalations++;
    }

    // SLA breach is independent of escalation and is recorded only once.
    const breachedIssues = await Issue.find({
        status: { $in: ACTIVE_STATUSES },
        slaDeadline: { $ne: null, $lte: now },
        slaBreached: false
    });

    for (const issue of breachedIssues) {
        const updated = await Issue.findOneAndUpdate(
            {
                _id: issue._id,
                status: { $in: ACTIVE_STATUSES },
                slaBreached: false,
                slaDeadline: { $ne: null, $lte: now }
            },
            { $set: { slaBreached: true } },
            { returnDocument: "after" }
        );

        if (!updated || !(await isIssueStillActive(updated._id))) continue;

        const recipient = updated.escalatedTo || updated.assignedTo || updated.reportedBy;
        await createAuditLog({
            issueId: updated._id,
            actorType: "system",
            action: "status_changed",
            previousStatus: updated.status,
            newStatus: updated.status,
            details: "SLA deadline exceeded. Issue marked as SLA breached."
        });

        // Do not send a breach notice if the issue was resolved while
        // the audit record was being written.
        if (recipient && await isIssueStillActive(updated._id)) {
            await createNotification({
                recipient,
                issue: updated._id,
                type: "sla_breached",
                title: "SLA Breached",
                message: `Issue "${updated.title}" has exceeded its SLA deadline.`
            });
        }
        breaches++;
    }

    console.log(`SLA monitor: supervisor=${supervisorEscalations}, admin=${adminEscalations}, breaches=${breaches}`);
};

module.exports = monitorSLA;
