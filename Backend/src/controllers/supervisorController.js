const bcrypt = require("bcryptjs");
const User = require("../models/User");
const Issue = require("../models/Issue");
const { cleanString, isValidEmail, isStrongEnoughPassword, isValidObjectId } = require("../utils/validation");

const categories = ["electrical", "plumbing", "cleaning", "internet", "furniture"];

const createStaff = async (req, res) => {
    try {
        const name = cleanString(req.body.name);
        const email = cleanString(req.body.email).toLowerCase();
        const password = req.body.password;
        const staffCategory = cleanString(req.body.staffCategory).toLowerCase();
        if (!name || !isValidEmail(email) || !isStrongEnoughPassword(password) || !categories.includes(staffCategory)) return res.status(400).json({ message: "Valid name, email, password and staff category are required" });
        if (await User.exists({ email })) return res.status(409).json({ message: "User with this email already exists" });

        const staff = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 10), role: "staff", staffCategory, supervisorId: req.user.userId, mustChangePassword: true, isActive: true });
        return res.status(201).json({ message: "Staff created successfully", staff: { id: staff._id, name: staff.name, email: staff.email, staffCategory: staff.staffCategory, supervisorId: staff.supervisorId } });
    } catch (error) { return res.status(500).json({ message: "Server error" }); }
};

const getStaff = async (req, res) => {
    const staff = await User.find({ role: "staff", supervisorId: req.user.userId }).select("name email role staffCategory supervisorId isActive mustChangePassword createdAt").sort({ createdAt: -1 });
    return res.json({ count: staff.length, staff });
};

const updateStaff = async (req, res) => {
    try {
        if (!isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid staff ID" });
        const staff = await User.findOne({ _id: req.params.id, role: "staff", supervisorId: req.user.userId });
        if (!staff) return res.status(404).json({ message: "Staff not found" });

        const name = req.body.name !== undefined ? cleanString(req.body.name) : staff.name;
        const email = req.body.email !== undefined ? cleanString(req.body.email).toLowerCase() : staff.email;
        const category = req.body.staffCategory !== undefined ? cleanString(req.body.staffCategory).toLowerCase() : staff.staffCategory;
        if (!name || name.length > 100 || !isValidEmail(email) || !categories.includes(category)) return res.status(400).json({ message: "Invalid staff details" });
        if (email !== staff.email && await User.exists({ email, _id: { $ne: staff._id } })) return res.status(409).json({ message: "Email already in use" });

        staff.name = name;
        staff.email = email;
        staff.staffCategory = category;
        await staff.save();
        return res.json({ message: "Staff updated successfully", staff });
    } catch (error) { return res.status(500).json({ message: "Server error" }); }
};

const deactivateStaff = async (req, res) => {
    try {
        if (!isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid staff ID" });
        const staff = await User.findOne({ _id: req.params.id, role: "staff", supervisorId: req.user.userId, isActive: true });
        if (!staff) return res.status(404).json({ message: "Active staff not found" });

        const activeIssueCount = await Issue.countDocuments({
            assignedTo: staff._id,
            status: { $in: ["assigned", "in_progress"] }
        });
        if (activeIssueCount > 0) {
            return res.status(409).json({
                message: "Reassign or resolve this staff member's active issues before deactivation",
                activeIssueCount
            });
        }

        staff.isActive = false;
        await staff.save();
        return res.json({ message: "Staff deactivated successfully", staff: { _id: staff._id, name: staff.name, email: staff.email, role: staff.role, staffCategory: staff.staffCategory, isActive: staff.isActive } });
    } catch (error) {
        return res.status(500).json({ message: "Server error" });
    }
};

module.exports = { createStaff, getStaff, updateStaff, deactivateStaff };
