const jwt = require("jsonwebtoken");
const User = require("../models/User");

const protect = async (req, res, next) => {
    try {
        const header = req.headers.authorization;

        if (!header) {
            return res.status(401).json({ message: "Authentication token required" });
        }

        const parts = header.split(" ");
        if (parts.length !== 2 || parts[0] !== "Bearer") {
            return res.status(401).json({ message: "Invalid authorization format" });
        }

        const decoded = jwt.verify(parts[1], process.env.JWT_SECRET);
        const user = await User.findById(decoded.userId).select("_id name email role isActive mustChangePassword");

        if (!user) return res.status(401).json({ message: "User account not found" });
        if (!user.isActive) return res.status(403).json({ message: "Your account has been deactivated" });

        req.user = {
            userId: user._id.toString(),
            name: user.name,
            email: user.email,
            role: user.role,
            mustChangePassword: user.mustChangePassword
        };

        next();
    } catch (error) {
        if (error.name === "TokenExpiredError") return res.status(401).json({ message: "Authentication token expired" });
        if (error.name === "JsonWebTokenError") return res.status(401).json({ message: "Invalid authentication token" });
        return next(error);
    }
};

module.exports = protect;
