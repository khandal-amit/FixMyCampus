require("dotenv").config();
const connectDB = require("../config/database");
const Issue = require("../models/Issue");
const generateEmbedding = require("../services/embeddingService");
const findPotentialDuplicates = require("../services/duplicateDetectionService");

(async () => {
    try {
        await connectDB();
        const newIssue = { title: "Ceiling fan stopped working", description: "The fan is not working in classroom 204", location: "Classroom 204", category: "electrical" };
        newIssue.embedding = await generateEmbedding(`Title: ${newIssue.title}\nDescription: ${newIssue.description}\nLocation: ${newIssue.location}`);
        const duplicates = await findPotentialDuplicates(newIssue);
        console.table(duplicates);
    } catch (error) {
        console.error("Duplicate test error:", error.message);
        process.exitCode = 1;
    } finally {
        setTimeout(() => process.exit(), 100);
    }
})();
