const Issue = require("../models/Issue");
const LocationStats = require("../models/LocationStats");

const activeMatch = { status: { $nin: ["rejected", "merged"] } };

const getLocationIssueStats = async () => Issue.aggregate([
    { $match: activeMatch },
    { $group: { _id: "$location", issueCount: { $sum: 1 } } },
    { $project: { _id: 0, location: "$_id", issueCount: 1 } },
    { $sort: { issueCount: -1 } }
]);

const getCategoryIssueStats = async () => Issue.aggregate([
    { $match: activeMatch },
    { $group: { _id: "$category", issueCount: { $sum: 1 } } },
    { $project: { _id: 0, category: "$_id", issueCount: 1 } },
    { $sort: { issueCount: -1 } }
]);

const getLocationCategoryStats = async () => Issue.aggregate([
    { $match: activeMatch },
    { $group: { _id: { location: "$location", category: "$category" }, issueCount: { $sum: 1 } } },
    { $project: { _id: 0, location: "$_id.location", category: "$_id.category", issueCount: 1 } },
    { $sort: { issueCount: -1 } }
]);

const countWindow = async (start, end) => Issue.aggregate([
    { $match: { ...activeMatch, createdAt: { $gte: start, $lt: end } } },
    { $group: { _id: { location: "$location", category: "$category" }, count: { $sum: 1 } } }
]);

const getTimeBasedStats = async () => {
    const end = new Date();
    const recentStart = new Date(end.getTime() - 7 * 86400000);
    const previousStart = new Date(end.getTime() - 14 * 86400000);
    return {
        recentStats: await countWindow(recentStart, end),
        previousStats: await countWindow(previousStart, recentStart)
    };
};

const detectHotspots = async () => {
    const end = new Date();
    const recentStart = new Date(end.getTime() - 7 * 86400000);
    const previousStart = new Date(end.getTime() - 14 * 86400000);

    const recent = await countWindow(recentStart, end);
    const previous = await countWindow(previousStart, recentStart);
    const previousMap = new Map(previous.map(x => [`${x._id.location}|${x._id.category}`, x.count]));
    const hotspots = [];

    // Clear old hotspot flags first so locations that no longer qualify do not remain stale.
    await LocationStats.updateMany({ isHotspot: true }, { $set: { isHotspot: false } });

    for (const row of recent) {
        const key = `${row._id.location}|${row._id.category}`;
        const baseline = previousMap.get(key) || 0;
        const anomalyScore = baseline === 0 ? (row.count > 0 ? 1 : 0) : row.count / baseline;
        const isHotspot = row.count >= 3 && anomalyScore >= 1.5;

        const data = {
            location: row._id.location,
            category: row._id.category,
            rollingWindowCount: row.count,
            historicalBaselineAvg: baseline,
            anomalyScore,
            isHotspot,
            computedAt: end
        };

        await LocationStats.findOneAndUpdate(
            { location: data.location, category: data.category },
            data,
            { upsert: true, returnDocument: "after" }
        );

        if (isHotspot) hotspots.push(data);
    }

    return hotspots.sort((a, b) => b.anomalyScore - a.anomalyScore);
};

const getStoredHotspots = async () => LocationStats.find({ isHotspot: true }).sort({ anomalyScore: -1, rollingWindowCount: -1 });

module.exports = {
    getLocationIssueStats,
    getCategoryIssueStats,
    getLocationCategoryStats,
    getTimeBasedStats,
    detectHotspots,
    getStoredHotspots
};
