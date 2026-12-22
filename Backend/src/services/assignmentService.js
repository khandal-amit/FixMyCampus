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
        .select("name email staffCategory supervisorId")
        .lean();

    if (staff.length === 0) {
        return {
            recommendedStaff: null,
            candidates: []
        };
    }

    const staffIds = staff.map(member => member._id);
    const workloadRows = await Issue.aggregate([
        {
            $match: {
                assignedTo: { $in: staffIds },
                status: { $in: ["assigned", "in_progress"] }
            }
        },
        { $group: { _id: "$assignedTo", activeIssueCount: { $sum: 1 } } }
    ]);
    const workloadByStaffId = new Map(
        workloadRows.map(row => [String(row._id), row.activeIssueCount])
    );

    const candidates = staff.map(member => ({
        id: member._id,
        name: member.name,
        email: member.email,
        staffCategory: member.staffCategory,
        activeIssueCount: workloadByStaffId.get(String(member._id)) || 0
    }));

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
