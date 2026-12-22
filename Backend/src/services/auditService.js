const AuditLog = require("../models/AuditLog");

const createAuditLog = async ({
    issueId,
    userId = null,
    actorType = "user",
    action,
    previousStatus = null,
    newStatus = null,
    details = null
}) => {
    const log = await AuditLog.create({
        issue: issueId,
        performedBy: userId,
        actorType,
        action,
        previousStatus,
        newStatus,
        details
    });

    return log;
};

module.exports = createAuditLog;
