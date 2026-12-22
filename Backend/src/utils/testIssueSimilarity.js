require("dotenv").config();
const generateEmbedding = require("../services/embeddingService");
const calculateIssueSimilarity = require("../services/issueSimilarityService");

const pairs = [
    ["Fan is not working", "Ceiling fan stopped working", "Classroom 204", "electrical"],
    ["Water pipe is leaking", "Water leakage near lab", "Laboratory", "plumbing"],
    ["Fan is not working", "Water pipe is leaking", "Different locations", "electrical"]
];

(async () => {
    for (const [title1, title2, location, category] of pairs) {
        const issue1 = { title: title1, description: title1, location, category };
        const issue2 = { title: title2, description: title2, location, category };
        issue1.embedding = await generateEmbedding(`${title1} ${location}`);
        issue2.embedding = await generateEmbedding(`${title2} ${location}`);
        console.log(calculateIssueSimilarity(issue1, issue2));
    }
})();
