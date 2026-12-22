const Notification = require("../models/Notification");
const { isValidObjectId } = require("../utils/validation");

const getMyNotifications = async (req, res) => {
    const limit = Math.min(Number(req.query.limit) || 30, 100);
    const notifications = await Notification.find({ recipient: req.user.userId }).populate("issue", "title status").sort({ createdAt: -1 }).limit(limit);
    const unreadCount = await Notification.countDocuments({ recipient: req.user.userId, isRead: false });
    return res.json({ count: notifications.length, unreadCount, notifications });
};

const markNotificationRead = async (req, res) => {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid notification ID" });
    const notification = await Notification.findOneAndUpdate({ _id: req.params.id, recipient: req.user.userId }, { isRead: true }, { returnDocument: "after" });
    if (!notification) return res.status(404).json({ message: "Notification not found" });
    return res.json({ message: "Notification marked as read", notification });
};

const markAllNotificationsRead = async (req, res) => {
    const result = await Notification.updateMany({ recipient: req.user.userId, isRead: false }, { $set: { isRead: true } });
    return res.json({ message: "All notifications marked as read", modifiedCount: result.modifiedCount });
};

const getUnreadCount = async (req, res) => {
    const count = await Notification.countDocuments({ recipient: req.user.userId, isRead: false });
    return res.json({ unreadCount: count });
};

module.exports = { getMyNotifications, markNotificationRead, markAllNotificationsRead, getUnreadCount };
