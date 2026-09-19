const User = require("../models/User");
const Issue = require("../models/Issue");

const getRecommendedStaff = async (issue, supervisorId = null) => {
    const filter = {
        role: "staff",
        isActive: true,
        staffCategory: issue.category
    };

    if (supervisorId) {
        filter.supervisorId = supervisorId;
    }

    const staff = await User.find(filter)
        .select("name email staffCategory supervisorId");

    if (staff.length === 0) {
        return {
            recommendedStaff: null,
            candidates: []
        };
    }

    const candidates = [];

    for (const member of staff) {
        const activeIssueCount = await Issue.countDocuments({
            assignedTo: member._id,
            status: {
                $in: ["assigned", "in_progress"]
            }
        });

        candidates.push({
            id: member._id,
            name: member.name,
            email: member.email,
            staffCategory: member.staffCategory,
            activeIssueCount
        });
    }

    candidates.sort((a, b) => {
        if (a.activeIssueCount !== b.activeIssueCount) {
            return a.activeIssueCount - b.activeIssueCount;
        }

        return a.name.localeCompare(b.name);
    });

    return {
        recommendedStaff: candidates[0],
        candidates
    };
};

module.exports = getRecommendedStaff;
