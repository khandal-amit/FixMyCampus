const cosineSimilarity = require("./cosineSimilarity");

const getWords = (text) => {
    return new Set(
        String(text || "")
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, " ")
            .split(/\s+/)
            .filter(word => word.length > 2)
    );
};

const getKeywordOverlap = (issue1, issue2) => {
    const firstWords = getWords(
        `${issue1.title} ${issue1.description}`
    );

    const secondWords = getWords(
        `${issue2.title} ${issue2.description}`
    );

    if (firstWords.size === 0 || secondWords.size === 0) {
        return 0;
    }

    let commonWords = 0;

    for (const word of firstWords) {
        if (secondWords.has(word)) {
            commonWords++;
        }
    }

    const allWords = new Set([
        ...firstWords,
        ...secondWords
    ]);

    return commonWords / allWords.size;
};

const normalize = (value) => {
    return String(value || "")
        .trim()
        .toLowerCase();
};

const calculateIssueSimilarity = (issue1, issue2) => {
    const semanticSimilarity = cosineSimilarity(
        issue1.embedding,
        issue2.embedding
    );

    const keywordOverlap = getKeywordOverlap(issue1, issue2);

    const categoryMatch =
        normalize(issue1.category) === normalize(issue2.category);

    const locationMatch =
        normalize(issue1.location) === normalize(issue2.location);

    let finalScore =
        semanticSimilarity * 0.60 +
        keywordOverlap * 0.40;

    if (!categoryMatch) {
        finalScore = finalScore * 0.50;
    }

    if (locationMatch) {
        finalScore = finalScore + 0.10;
    }

    finalScore = Math.min(1, finalScore);

    return {
        semanticSimilarity,
        keywordOverlap,
        categoryMatch,
        locationMatch,
        finalScore
    };
};

module.exports = calculateIssueSimilarity;
