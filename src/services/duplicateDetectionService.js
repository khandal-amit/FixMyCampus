const Issue = require("../models/Issue");
const calculateIssueSimilarity = require("./issueSimilarityService");

const findPotentialDuplicates = async (newIssue, limit = 10) => {
    if (!newIssue.embedding?.length) return [];

    const issues = await Issue.find({
        _id: { $ne: newIssue._id },
        status: { $in: ["reported", "assigned", "in_progress"] },
        embedding: { $exists: true, $ne: [] }
    })
        .select("title description category location embedding status")
        .limit(200);

    const results = [];

    for (const issue of issues) {
        const similarity = calculateIssueSimilarity(newIssue, issue);
        if (similarity.finalScore >= 0.45) {
            results.push({
                issueId: issue._id,
                title: issue.title,
                location: issue.location,
                category: issue.category,
                status: issue.status,
                similarity: similarity.finalScore,
                semanticSimilarity: similarity.semanticSimilarity,
                keywordOverlap: similarity.keywordOverlap
            });
        }
    }

    return results.sort((a, b) => b.similarity - a.similarity).slice(0, limit);
};

module.exports = findPotentialDuplicates;
