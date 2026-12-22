const Issue = require("../models/Issue");
const calculateIssueSimilarity = require("./issueSimilarityService");

const ACTIVE_STATUSES = ["reported", "assigned", "in_progress"];
const MIN_SIMILARITY = 0.45;
const DEFAULT_VECTOR_INDEX = "issue_embedding_vector_index";

const toCandidate = (issue, similarity) => ({
    issueId: issue._id,
    title: issue.title,
    location: issue.location,
    category: issue.category,
    status: issue.status,
    similarity: similarity.finalScore,
    semanticSimilarity: similarity.semanticSimilarity,
    keywordOverlap: similarity.keywordOverlap
});

const rankCandidates = (newIssue, issues, limit) => {
    const results = [];

    for (const issue of issues) {
        if (String(issue._id) === String(newIssue._id)) continue;
        if (!issue.embedding?.length) continue;

        const similarity = calculateIssueSimilarity(newIssue, issue);

        if (similarity.finalScore >= MIN_SIMILARITY) {
            results.push(toCandidate(issue, similarity));
        }
    }

    return results
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, limit);
};

const findWithVectorSearch = async (newIssue, limit) => {
    const indexName =
        process.env.ATLAS_VECTOR_INDEX_NAME || DEFAULT_VECTOR_INDEX;

    const candidatePool = Math.min(Math.max(limit * 10, 50), 200);

    const issues = await Issue.aggregate([
        {
            $vectorSearch: {
                index: indexName,
                path: "embedding",
                queryVector: newIssue.embedding,
                numCandidates: Math.min(candidatePool * 20, 10000),
                limit: candidatePool,
                filter: {
                    status: { $in: ACTIVE_STATUSES }
                }
            }
        },
        {
            $project: {
                title: 1,
                description: 1,
                category: 1,
                location: 1,
                status: 1,
                embedding: 1
            }
        }
    ]);

    return rankCandidates(newIssue, issues, limit);
};

const findWithIndexedFallback = async (newIssue, limit) => {
    // Fallback keeps issue reporting available before Atlas Vector Search
    // is configured. This is a bounded candidate scan, not a full scan.
    const issues = await Issue.find({
        _id: { $ne: newIssue._id },
        status: { $in: ACTIVE_STATUSES },
        category: newIssue.category,
        embedding: { $exists: true, $ne: [] }
    })
        .select("+embedding title description category location status")
        .sort({ createdAt: -1 })
        .limit(200)
        .lean();

    return rankCandidates(newIssue, issues, limit);
};

const findPotentialDuplicates = async (newIssue, limit = 10, options = {}) => {
    if (!newIssue.embedding?.length) {
        return options.includeMetadata
            ? { candidates: [], searchMode: "not-run", warning: "Embedding is missing" }
            : [];
    }

    if (process.env.ATLAS_VECTOR_SEARCH_ENABLED === "true") {
        try {
            const candidates = await findWithVectorSearch(newIssue, limit);
            return options.includeMetadata
                ? { candidates, searchMode: "atlas-vector-search", warning: null }
                : candidates;
        } catch (error) {
            console.error(
                "Atlas Vector Search unavailable; using indexed fallback:",
                error.message
            );
            const candidates = await findWithIndexedFallback(newIssue, limit);
            return options.includeMetadata
                ? {
                    candidates,
                    searchMode: "indexed-fallback",
                    warning: error.message
                }
                : candidates;
        }
    }

    const candidates = await findWithIndexedFallback(newIssue, limit);
    return options.includeMetadata
        ? { candidates, searchMode: "indexed-fallback", warning: "Atlas Vector Search is disabled" }
        : candidates;
};

module.exports = findPotentialDuplicates;
