const cron = require("node-cron");
const monitorSLA = require("../services/slaMonitorService");

const runSLAJob = async () => {
    try {
        await monitorSLA();
    } catch (error) {
        console.error("SLA job error:", error.message);
    }
};

cron.schedule("* * * * *", runSLAJob);

module.exports = runSLAJob;
