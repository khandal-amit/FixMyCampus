const Rule = require("../models/Rule");
const { cleanString, isValidObjectId } = require("../utils/validation");
const categories = ["electrical", "plumbing", "cleaning", "internet", "furniture"];
const priorities = ["low", "medium", "high", "critical"];

const validateRuleInput = body => {
    const name = cleanString(body.name);
    const slaHours = Number(body.slaHours);
    const escalationAfterHours = Number(body.escalationAfterHours);
    if (!name || name.length > 100 || !Number.isFinite(slaHours) || slaHours < 1 || slaHours > 720 || !Number.isFinite(escalationAfterHours) || escalationAfterHours < 1 || escalationAfterHours > slaHours) return null;
    if (body.category != null && !categories.includes(body.category)) return null;
    if (body.priority != null && !priorities.includes(body.priority)) return null;
    const escalationLevel = body.escalationLevel == null ? 1 : Number(body.escalationLevel);
    if (!Number.isInteger(escalationLevel) || ![1, 2].includes(escalationLevel)) return null;
    return { name, slaHours, escalationAfterHours, category: body.category || null, priority: body.priority || null, escalationLevel };
};

const createRule = async (req, res) => {
    const data = validateRuleInput(req.body);
    if (!data) return res.status(400).json({ message: "Invalid SLA rule data" });
    const rule = await Rule.create({ ...data, createdBy: req.user.userId, updatedBy: req.user.userId });
    return res.status(201).json({ message: "SLA rule created successfully", rule });
};

const getRules = async (req, res) => {
    const rules = await Rule.find().populate("createdBy", "name email").populate("updatedBy", "name email").sort({ createdAt: -1 });
    return res.json({ count: rules.length, rules });
};

const updateRule = async (req, res) => {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid rule ID" });
    const rule = await Rule.findById(req.params.id);
    if (!rule) return res.status(404).json({ message: "Rule not found" });

    const data = validateRuleInput({ ...rule.toObject(), ...req.body });
    if (!data) return res.status(400).json({ message: "Invalid SLA rule data" });
    Object.assign(rule, data, { updatedBy: req.user.userId });
    await rule.save();
    return res.json({ message: "SLA rule updated successfully", rule });
};

const toggleRule = async (req, res) => {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid rule ID" });
    const rule = await Rule.findById(req.params.id);
    if (!rule) return res.status(404).json({ message: "Rule not found" });
    rule.isActive = !rule.isActive;
    rule.updatedBy = req.user.userId;
    await rule.save();
    return res.json({ message: `Rule ${rule.isActive ? "activated" : "deactivated"}`, rule });
};

module.exports = { createRule, getRules, updateRule, toggleRule };
