const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100
        },
        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true,
            maxlength: 150
        },
        passwordHash: {
            type: String,
            required: true,
            select: false
        },
        role: {
            type: String,
            enum: ["reporter", "staff", "supervisor", "admin"],
            default: "reporter",
            index: true
        },
        staffCategory: {
            type: String,
            enum: ["electrical", "plumbing", "cleaning", "internet", "furniture", null],
            default: null,
            index: true
        },
        supervisorId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
            index: true
        },
        mustChangePassword: {
            type: Boolean,
            default: true
        },
        isActive: {
            type: Boolean,
            default: true,
            index: true
        },
        resetPasswordToken: {
            type: String,
            default: null,
            select: false
        },
        resetPasswordExpires: {
            type: Date,
            default: null,
            select: false
        }
    },
    { timestamps: true }
);

userSchema.index({ role: 1, isActive: 1 });
userSchema.index({ supervisorId: 1, role: 1, isActive: 1 });

module.exports = mongoose.model("User", userSchema);
