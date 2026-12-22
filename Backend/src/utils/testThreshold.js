require("dotenv").config();
const generateEmbedding = require("../services/embeddingService");
const calculateIssueSimilarity = require("../services/issueSimilarityService");

const pairs = [
    { a: ["Fan is not working", "Ceiling fan has stopped working", "Classroom 204", "electrical"], b: ["Ceiling fan stopped working", "Fan is not working in the classroom", "Classroom 204", "electrical"], expected: true },
    { a: ["Water pipe is leaking", "Water leakage from pipe", "Laboratory", "plumbing"], b: ["Water leakage near lab", "Pipe is leaking water", "Laboratory", "plumbing"], expected: true },
    { a: ["Fan is not working", "Ceiling fan has stopped", "Classroom 204", "electrical"], b: ["Water pipe is leaking", "Water leaking near laboratory", "Laboratory", "plumbing"], expected: false },
    { a: ["Chair is broken", "Classroom chair damaged", "Classroom 205", "furniture"], b: ["Desk is broken", "Classroom desk damaged", "Classroom 205", "furniture"], expected: false }
];

(async () => {
    const results = [];
    for (const pair of pairs) {
        const [t1, d1, l1, c1] = pair.a;
        const [t2, d2, l2, c2] = pair.b;
        const issue1 = { title: t1, description: d1, location: l1, category: c1 };
        const issue2 = { title: t2, description: d2, location: l2, category: c2 };
        issue1.embedding = await generateEmbedding(`${t1} ${d1} ${l1}`);
        issue2.embedding = await generateEmbedding(`${t2} ${d2} ${l2}`);
        results.push({ score: calculateIssueSimilarity(issue1, issue2).finalScore, expected: pair.expected });
    }

    for (let threshold = 0.50; threshold <= 0.85; threshold += 0.05) {
        let TP = 0, TN = 0, FP = 0, FN = 0;
        for (const r of results) {
            const predicted = r.score >= threshold;
            if (r.expected && predicted) TP++;
            else if (r.expected && !predicted) FN++;
            else if (!r.expected && predicted) FP++;
            else TN++;
        }
        const precision = TP + FP ? TP / (TP + FP) : 0;
        const recall = TP + FN ? TP / (TP + FN) : 0;
        const f1 = precision + recall ? 2 * precision * recall / (precision + recall) : 0;
        const accuracy = (TP + TN) / results.length;
        console.log(`${threshold.toFixed(2)} | ${(accuracy * 100).toFixed(1)}% | ${(precision * 100).toFixed(1)}% | ${(recall * 100).toFixed(1)}% | ${(f1 * 100).toFixed(1)}%`);
    }
})();
