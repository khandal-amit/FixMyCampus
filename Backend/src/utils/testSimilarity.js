require("dotenv").config();
const generateEmbedding = require("../services/embeddingService");
const cosineSimilarity = require("../services/cosineSimilarity");

(async () => {
    try {
        const issue1 = "Fan is not working in classroom 204";
        const issue2 = "Ceiling fan of room has stopped working";
        const issue3 = "Water pipe is leaking near the laboratory";

        const [embedding1, embedding2, embedding3] = await Promise.all([
            generateEmbedding(issue1),
            generateEmbedding(issue2),
            generateEmbedding(issue3)
        ]);

        console.log("Issue 1 ↔ Issue 2:", cosineSimilarity(embedding1, embedding2));
        console.log("Issue 1 ↔ Issue 3:", cosineSimilarity(embedding1, embedding3));
    } catch (error) {
        console.error("Similarity error:", error.message);
        process.exitCode = 1;
    }
})();
