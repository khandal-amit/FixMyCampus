const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const User = require("../models/User");
const { cleanString, isValidEmail, isStrongEnoughPassword } = require("../utils/validation");

const signToken = userId => jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: "7d" });

const registerUser = async (req, res) => {
    try {
        const name = cleanString(req.body.name);
        const email = cleanString(req.body.email).toLowerCase();
        const password = req.body.password;

        if (!name || !email || !password) return res.status(400).json({ message: "Name, email and password are required" });
        if (name.length > 100) return res.status(400).json({ message: "Name cannot exceed 100 characters" });
        if (!isValidEmail(email)) return res.status(400).json({ message: "Please provide a valid email" });
        if (!isStrongEnoughPassword(password)) return res.status(400).json({ message: "Password must be between 8 and 128 characters" });
        if (await User.exists({ email })) return res.status(409).json({ message: "User with this email already exists" });

        const user = await User.create({
            name,
            email,
            passwordHash: await bcrypt.hash(password, 10),
            role: "reporter",
            mustChangePassword: false,
            isActive: true
        });

        return res.status(201).json({ message: "User registered successfully", user: { id: user._id, name: user.name, email: user.email, role: user.role } });
    } catch (error) { return res.status(500).json({ message: "Server error" }); }
};

const loginUser = async (req, res) => {
    try {
        const email = cleanString(req.body.email).toLowerCase();
        const password = req.body.password;
        if (!email || !password || !isValidEmail(email)) return res.status(400).json({ message: "Valid email and password are required" });

        const user = await User.findOne({ email }).select("+passwordHash");
        if (!user || !(await bcrypt.compare(password, user.passwordHash))) return res.status(401).json({ message: "Invalid email or password" });
        if (!user.isActive) return res.status(403).json({ message: "Your account has been deactivated" });

        return res.status(200).json({
            message: "Login successful",
            token: signToken(user._id),
            mustChangePassword: user.mustChangePassword,
            user: { id: user._id, name: user.name, email: user.email, role: user.role }
        });
    } catch (error) { return res.status(500).json({ message: "Server error" }); }
};

const getProfile = async (req, res) => {
    const user = await User.findById(req.user.userId).select("-passwordHash -resetPasswordToken -resetPasswordExpires");
    return res.status(200).json({ user });
};

const changePassword = async (req, res) => {
    try {
        const currentPassword = req.body.currentPassword;
        const newPassword = req.body.newPassword;
        if (!currentPassword || !isStrongEnoughPassword(newPassword)) return res.status(400).json({ message: "Current password and a valid new password are required" });

        const user = await User.findById(req.user.userId).select("+passwordHash");
        if (!user) return res.status(404).json({ message: "User not found" });
        if (!(await bcrypt.compare(currentPassword, user.passwordHash))) return res.status(400).json({ message: "Current password is incorrect" });
        if (await bcrypt.compare(newPassword, user.passwordHash)) return res.status(400).json({ message: "New password must be different" });

        user.passwordHash = await bcrypt.hash(newPassword, 10);
        user.mustChangePassword = false;
        await user.save();
        return res.status(200).json({ message: "Password changed successfully" });
    } catch (error) { return res.status(500).json({ message: "Server error" }); }
};

const forgotPassword = async (req, res) => {
    try {
        const email = cleanString(req.body.email).toLowerCase();
        if (!isValidEmail(email)) return res.status(400).json({ message: "Please provide a valid email" });

        const user = await User.findOne({ email });
        if (!user) return res.status(200).json({ message: "If the account exists, a reset link will be sent" });

        const emailApiKey = process.env.RESEND_API_KEY;
        const emailFrom = process.env.EMAIL_FROM;
        const frontendUrl = process.env.FRONTEND_URL;
        if (!emailApiKey || !emailFrom || !frontendUrl) {
            return res.status(503).json({ message: "Password reset email is not configured. Contact your campus administrator." });
        }

        const token = crypto.randomBytes(32).toString("hex");
        user.resetPasswordToken = crypto.createHash("sha256").update(token).digest("hex");
        user.resetPasswordExpires = new Date(Date.now() + 15 * 60 * 1000);
        await user.save();

        const resetUrl = `${frontendUrl.replace(/\\/+$/, "")}/reset-password/${token}`;
        const emailResponse = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${emailApiKey}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                from: emailFrom,
                to: [user.email],
                subject: "Reset your FixMyCampus password",
                html: `<p>We received a request to reset your FixMyCampus password.</p><p><a href="${resetUrl}">Reset password</a></p><p>This link expires in 15 minutes. If you did not request this, you can ignore this email.</p>`
            })
        });

        if (!emailResponse.ok) {
            user.resetPasswordToken = null;
            user.resetPasswordExpires = null;
            await user.save();
            console.error("Password reset email delivery failed:", emailResponse.status);
            return res.status(502).json({ message: "Could not send the password reset email. Please try again later." });
        }

        return res.status(200).json({ message: "If the account exists, a reset link will be sent" });
    } catch (error) { return res.status(500).json({ message: "Server error" }); }
};

const resetPassword = async (req, res) => {
    try {
        const newPassword = req.body.newPassword;
        if (!isStrongEnoughPassword(newPassword)) return res.status(400).json({ message: "New password must be between 8 and 128 characters" });

        const hashedToken = crypto.createHash("sha256").update(req.params.token || "").digest("hex");
        const user = await User.findOne({ resetPasswordToken: hashedToken, resetPasswordExpires: { $gt: new Date() } }).select("+resetPasswordToken +resetPasswordExpires +passwordHash");
        if (!user) return res.status(400).json({ message: "Invalid or expired reset token" });

        user.passwordHash = await bcrypt.hash(newPassword, 10);
        user.resetPasswordToken = null;
        user.resetPasswordExpires = null;
        user.mustChangePassword = false;
        await user.save();
        return res.status(200).json({ message: "Password reset successfully" });
    } catch (error) { return res.status(500).json({ message: "Server error" }); }
};

module.exports = { registerUser, loginUser, getProfile, changePassword, forgotPassword, resetPassword };
