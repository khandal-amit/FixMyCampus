require("dotenv").config();
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const connectDB = require("../config/database");

const createAdmin = async () => {
    try {
        await connectDB();
        const existingAdmin = await User.findOne({ role: "admin" });
        if (existingAdmin) {
            console.log("Admin already exists");
            process.exit(0);
        }

        await User.create({
            name: "System Admin",
            email: "admin@gmail.com",
            passwordHash: await bcrypt.hash("admin@123", 10),
            role: "admin",
            mustChangePassword: true,
            isActive: true
        });

        console.log("Admin created successfully");
        process.exit(0);
    } catch (error) {
        console.error("Error creating admin:", error.message);
        process.exit(1);
    }
};

createAdmin();
