const cron = require("node-cron");
const { detectHotspots } = require("../services/hotspotService");

const runHotspotJob = async () => {
    try {
        const hotspots = await detectHotspots();
        console.log(`Hotspot job completed. Hotspots: ${hotspots.length}`);
    } catch (error) {
        console.error("Hotspot job error:", error.message);
    }
};

cron.schedule("0 * * * *", runHotspotJob);

module.exports = runHotspotJob;
