require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/database");
const Issue = require("../models/Issue");

const migrateMergedIssueStatuses = async () => {
    try {
        await connectDB();

        const result = await Issue.updateMany(
            {
                mergedIntoIssueId: { $ne: null },
                status: "closed"
            },
            {
                $set: {
                    status: "merged",
                    closedAt: null,
                    resolvedAt: null
                }
            }
        );

        console.log(`Migrated ${result.modifiedCount} previously merged issue(s) to status "merged".`);
    } catch (error) {
        console.error("Merged issue status migration failed:", error.message);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
};

migrateMergedIssueStatuses();
