require("dotenv").config();
const generateEmbedding = require("../services/embeddingService");

(async () => {
    try {
        const embedding = await generateEmbedding("Fan is not working in classroom 204");
        console.log("Embedding generated successfully");
        console.log("Embedding length:", embedding.length);
        console.log("First 10 values:", embedding.slice(0, 10));
    } catch (error) {
        console.error("Embedding error:", error.message);
        process.exitCode = 1;
    }
})();
