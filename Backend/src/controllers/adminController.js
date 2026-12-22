const bcrypt = require("bcryptjs");
const User = require("../models/User");
const Issue = require("../models/Issue");
const { cleanString, isValidEmail, isStrongEnoughPassword, isValidObjectId } = require("../utils/validation");

const createSupervisor = async (req, res) => {
    try {
        const name = cleanString(req.body.name);
        const email = cleanString(req.body.email).toLowerCase();
        const password = req.body.password;
        if (!name || !email || !isValidEmail(email) || !isStrongEnoughPassword(password)) return res.status(400).json({ message: "Valid name, email and password are required" });
        if (await User.exists({ email })) return res.status(409).json({ message: "User with this email already exists" });

        const user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 10), role: "supervisor", mustChangePassword: true, isActive: true });
        return res.status(201).json({ message: "Supervisor created successfully", supervisor: { id: user._id, name: user.name, email: user.email, role: user.role } });
    } catch (error) { return res.status(500).json({ message: "Server error" }); }
};

const getSupervisors = async (req, res) => {
    const supervisors = await User.find({ role: "supervisor" }).select("name email role isActive mustChangePassword createdAt").sort({ createdAt: -1 });
    return res.json({ count: supervisors.length, supervisors });
};

const updateSupervisor = async (req, res) => {
    try {
        if (!isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid supervisor ID" });
        const supervisor = await User.findOne({ _id: req.params.id, role: "supervisor" });
        if (!supervisor) return res.status(404).json({ message: "Supervisor not found" });

        const name = req.body.name !== undefined ? cleanString(req.body.name) : supervisor.name;
        const email = req.body.email !== undefined ? cleanString(req.body.email).toLowerCase() : supervisor.email;
        if (!name || name.length > 100 || !isValidEmail(email)) return res.status(400).json({ message: "Invalid name or email" });
        if (email !== supervisor.email && await User.exists({ email, _id: { $ne: supervisor._id } })) return res.status(409).json({ message: "Email already in use" });

        supervisor.name = name;
        supervisor.email = email;
        await supervisor.save();
        return res.json({ message: "Supervisor updated successfully", supervisor: { id: supervisor._id, name: supervisor.name, email: supervisor.email, isActive: supervisor.isActive } });
    } catch (error) { return res.status(500).json({ message: "Server error" }); }
};

const deactivateSupervisor = async (req, res) => {
    try {
        if (!isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid supervisor ID" });
        const supervisor = await User.findOne({ _id: req.params.id, role: "supervisor", isActive: true });
        if (!supervisor) return res.status(404).json({ message: "Active supervisor not found" });

        const activeStaffCount = await User.countDocuments({
            role: "staff",
            supervisorId: supervisor._id,
            isActive: true
        });
        const activeIssueCount = await Issue.countDocuments({
            assignedTo: { $in: await User.find({ role: "staff", supervisorId: supervisor._id }).distinct("_id") },
            status: { $in: ["assigned", "in_progress"] }
        });
        if (activeStaffCount > 0 || activeIssueCount > 0) {
            return res.status(409).json({
                message: "Transfer or deactivate this supervisor's staff and reassign active issues before deactivation",
                activeStaffCount,
                activeIssueCount
            });
        }

        supervisor.isActive = false;
        await supervisor.save();
        return res.json({ message: "Supervisor deactivated successfully", supervisor: { _id: supervisor._id, name: supervisor.name, email: supervisor.email, role: supervisor.role, isActive: supervisor.isActive } });
    } catch (error) {
        return res.status(500).json({ message: "Server error" });
    }
};

const getAllStaff = async (req, res) => {
    const staff = await User.find({ role: "staff" }).select("name email role staffCategory supervisorId isActive mustChangePassword createdAt").populate("supervisorId", "name email").sort({ createdAt: -1 });
    return res.json({ count: staff.length, staff });
};

module.exports = { createSupervisor, getSupervisors, updateSupervisor, deactivateSupervisor, getAllStaff };
