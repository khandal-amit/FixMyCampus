const Rule = require("../models/Rule");

const applySLARule = async (issue) => {
    const rules = await Rule.find({ isActive: true }).lean();
    const matchingRules = rules.filter((rule) => {
        const categoryMatches = !rule.category || rule.category === issue.category;
        const priorityMatches = !rule.priority || rule.priority === issue.priority;
        return categoryMatches && priorityMatches;
    });

    matchingRules.sort((a, b) => {
        const specificityA = Number(!!a.category) + Number(!!a.priority);
        const specificityB = Number(!!b.category) + Number(!!b.priority);
        return specificityB - specificityA;
    });

    const rule = matchingRules[0];
    const now = new Date();

    if (!rule) {
        issue.slaDeadline = null;
        issue.escalationDeadline = null;
        issue.nextEscalationDeadline = null;
        issue.escalationLevel = 0;
        issue.escalationIntervalHours = null;
        issue.maxEscalationLevel = 2;
        issue.isEscalated = false;
        issue.slaBreached = false;
        issue.escalatedTo = null;
        issue.appliedRule = null;
        await issue.save();
        return issue;
    }

    const slaHours = Number(rule.slaHours);
    const escalationHours = Number(rule.escalationAfterHours);
    const maxEscalationLevel = Number(rule.escalationLevel) === 1 ? 1 : 2;

    issue.slaDeadline = new Date(now.getTime() + slaHours * 60 * 60 * 1000);
    issue.escalationDeadline = new Date(now.getTime() + escalationHours * 60 * 60 * 1000);
    issue.nextEscalationDeadline = null;
    issue.escalationLevel = 0;
    issue.escalationIntervalHours = escalationHours;
    issue.maxEscalationLevel = maxEscalationLevel;
    issue.isEscalated = false;
    issue.slaBreached = false;
    issue.escalatedTo = null;
    issue.appliedRule = rule._id;

    await issue.save();
    return issue;
};

module.exports = applySLARule;
