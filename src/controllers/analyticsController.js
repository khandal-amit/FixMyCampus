const Issue = require("../models/Issue");
const { getLocationIssueStats, getCategoryIssueStats, getLocationCategoryStats, getTimeBasedStats, getStoredHotspots } = require("../services/hotspotService");

const summary = async (req, res) => {
    const [total, reported, assigned, inProgress, resolved, closed, rejected, breached] = await Promise.all([
        Issue.countDocuments(), Issue.countDocuments({ status: "reported" }), Issue.countDocuments({ status: "assigned" }), Issue.countDocuments({ status: "in_progress" }), Issue.countDocuments({ status: "resolved" }), Issue.countDocuments({ status: "closed" }), Issue.countDocuments({ status: "rejected" }), Issue.countDocuments({ slaBreached: true })
    ]);
    return res.json({ total, reported, assigned, inProgress, resolved, closed, rejected, slaBreached: breached });
};

const categories = async (req, res) => res.json({ data: await getCategoryIssueStats() });
const locations = async (req, res) => res.json({ data: await getLocationIssueStats() });
const locationCategories = async (req, res) => res.json({ data: await getLocationCategoryStats() });
const time = async (req, res) => res.json(await getTimeBasedStats());
const hotspots = async (req, res) => res.json({ hotspots: await getStoredHotspots() });

const resolutionTime = async (req, res) => {
    const rows = await Issue.aggregate([
        { $match: { resolvedAt: { $ne: null }, createdAt: { $ne: null } } },
        { $project: { category: 1, priority: 1, hours: { $divide: [{ $subtract: ["$resolvedAt", "$createdAt"] }, 3600000] } } },
        { $group: { _id: null, averageHours: { $avg: "$hours" }, minHours: { $min: "$hours" }, maxHours: { $max: "$hours" }, resolvedIssues: { $sum: 1 } } }
    ]);
    return res.json(rows[0] || { averageHours: 0, minHours: 0, maxHours: 0, resolvedIssues: 0 });
};

module.exports = { summary, categories, locations, locationCategories, time, hotspots, resolutionTime };
