require("dotenv").config();
const connectDB = require("../config/database");
const { getLocationIssueStats, getCategoryIssueStats, getLocationCategoryStats, getTimeBasedStats, detectHotspots } = require("../services/hotspotService");

(async () => {
    try {
        await connectDB();
        console.log("Location stats:"); console.table(await getLocationIssueStats());
        console.log("Category stats:"); console.table(await getCategoryIssueStats());
        console.log("Location + category:"); console.table(await getLocationCategoryStats());
        console.log("Time stats:", await getTimeBasedStats());
        console.log("Hotspots:"); console.table(await detectHotspots());
    } catch (error) {
        console.error("Hotspot test error:", error.message);
        process.exitCode = 1;
    } finally {
        setTimeout(() => process.exit(), 100);
    }
})();
