const Notification = require("../models/Notification");

const createNotification = async (data) => {
    try {
        return await Notification.create(data);
    } catch (error) {
        console.error("Notification error:", error.message);
        return null;
    }
};

module.exports = createNotification;
