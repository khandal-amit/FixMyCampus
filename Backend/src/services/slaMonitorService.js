const Issue = require("../models/Issue");
const User = require("../models/User");
const createAuditLog = require("./auditService");
const createNotification = require("./notificationService");

const ACTIVE_STATUSES = ["reported", "assigned", "in_progress"];

const hoursFrom = (date) => Math.max(1, Math.round((Date.now() - new Date(date).getTime()) / 3600000));

const monitorSLA = async () => {
    const now = new Date();
    let supervisorEscalations = 0;
    let adminEscalations = 0;
    let breaches = 0;

    const staffLevelIssues = await Issue.find({
        status: { $in: ACTIVE_STATUSES },
        escalationLevel: 0,
        escalationDeadline: { $ne: null, $lte: now }
    });

    for (const issue of staffLevelIssues) {
        if (!issue.assignedTo) continue;

        const staff = await User.findOne({ _id: issue.assignedTo, role: "staff", isActive: true }).select("supervisorId name");
        if (!staff?.supervisorId) continue;

        const supervisor = await User.findOne({ _id: staff.supervisorId, role: "supervisor", isActive: true });
        if (!supervisor) continue;

        const updated = await Issue.findOneAndUpdate(
            { _id: issue._id, escalationLevel: 0, escalationDeadline: { $lte: now } },
            {
                $set: {
                    isEscalated: true,
                    escalationLevel: 1,
                    escalatedTo: supervisor._id,
                    escalationDeadline: null,
                    nextEscalationDeadline: new Date(now.getTime() + hoursFrom(issue.escalationDeadline) * 3600000)
                }
            },
            { returnDocument: "after" }
        );

        if (!updated) continue;

        await createAuditLog({
            issueId: issue._id,
            actorType: "system",
            action: "escalated",
            previousStatus: issue.status,
            newStatus: issue.status,
            details: "Automatic SLA escalation from staff level to supervisor level"
        });

        await createNotification({
            recipient: supervisor._id,
            issue: issue._id,
            type: "issue_escalated",
            title: "Issue Escalated",
            message: `Issue "${issue.title}" has been escalated to you because the staff-level SLA was exceeded.`
        });

        supervisorEscalations++;
    }

    const supervisorLevelIssues = await Issue.find({
        status: { $in: ACTIVE_STATUSES },
        escalationLevel: 1,
        nextEscalationDeadline: { $ne: null, $lte: now }
    });

    for (const issue of supervisorLevelIssues) {
        const admin = await User.findOne({ role: "admin", isActive: true });
        if (!admin) continue;

        const updated = await Issue.findOneAndUpdate(
            { _id: issue._id, escalationLevel: 1, nextEscalationDeadline: { $lte: now } },
            { $set: { escalationLevel: 2, escalatedTo: admin._id, nextEscalationDeadline: null, isEscalated: true } },
            { returnDocument: "after" }
        );

        if (!updated) continue;

        await createAuditLog({
            issueId: issue._id,
            actorType: "system",
            action: "escalated",
            previousStatus: issue.status,
            newStatus: issue.status,
            details: "Automatic SLA escalation from supervisor level to admin level"
        });

        await createNotification({
            recipient: admin._id,
            issue: issue._id,
            type: "issue_escalated",
            title: "Issue Escalated to Admin",
            message: `Issue "${issue.title}" has been escalated to admin because the supervisor-level SLA was exceeded.`
        });

        adminEscalations++;
    }

    const breachedIssues = await Issue.find({
        status: { $in: ACTIVE_STATUSES },
        slaDeadline: { $ne: null, $lte: now },
        slaBreached: false
    });

    for (const issue of breachedIssues) {
        const updated = await Issue.findOneAndUpdate(
            { _id: issue._id, slaBreached: false, slaDeadline: { $lte: now } },
            { $set: { slaBreached: true } },
            { returnDocument: "after" }
        );
        if (!updated) continue;

        const recipient = issue.escalatedTo || issue.assignedTo || issue.reportedBy;

        await createAuditLog({
            issueId: issue._id,
            actorType: "system",
            action: "status_changed",
            previousStatus: issue.status,
            newStatus: issue.status,
            details: "SLA deadline exceeded. Issue marked as SLA breached."
        });

        if (recipient) {
            await createNotification({
                recipient,
                issue: issue._id,
                type: "sla_breached",
                title: "SLA Breached",
                message: `Issue "${issue.title}" has exceeded its SLA deadline.`
            });
        }
        breaches++;
    }

    console.log(`SLA monitor: supervisor=${supervisorEscalations}, admin=${adminEscalations}, breaches=${breaches}`);
};

module.exports = monitorSLA;
