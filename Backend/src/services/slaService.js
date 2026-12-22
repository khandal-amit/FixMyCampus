const Rule = require("../models/Rule");

const applySLARule = async (issue) => {
    const rules = await Rule.find({
        isActive: true
    }).lean();

    const matchingRules = [];

    for (const rule of rules) {
        const categoryMatches =
            !rule.category || rule.category === issue.category;

        const priorityMatches =
            !rule.priority || rule.priority === issue.priority;

        if (categoryMatches && priorityMatches) {
            matchingRules.push(rule);
        }
    }

    if (matchingRules.length === 0) {
        return issue;
    }

    matchingRules.sort((a, b) => {
        const aScore =
            Number(!!a.category) + Number(!!a.priority);

        const bScore =
            Number(!!b.category) + Number(!!b.priority);

        return bScore - aScore;
    });

    const rule = matchingRules[0];
    const now = new Date();

    const slaHours = rule.slaHours;
    const escalationHours = Math.min(
        rule.escalationAfterHours,
        slaHours
    );

    issue.slaDeadline = new Date(
        now.getTime() + slaHours * 60 * 60 * 1000
    );

    issue.escalationDeadline = new Date(
        now.getTime() + escalationHours * 60 * 60 * 1000
    );

    issue.escalationLevel = 0;
    issue.nextEscalationDeadline = null;
    issue.isEscalated = false;
    issue.slaBreached = false;
    issue.appliedRule = rule._id;

    await issue.save();

    return issue;
};

module.exports = applySLARule;
