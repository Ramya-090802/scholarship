import Notification from "../../models/Notification.js";
import { invalidateStudentCache } from "./studentOverviewController.js";

/**
 * Controller for Student Notifications Page
 */
export const studentNotificationsController = {
  /**
   * GET /api/student/notifications & /api/notifications
   * Returns current user's notifications (unread first)
   */
  async getNotifications(req, res) {
    res.set("Cache-Control", "private, no-store");
    try {
      const userId = String(req.userId || req.user?._id || req.currentUserId);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 50));

      const [notifications, unreadCount] = await Promise.all([
        Notification.find({ userId })
          .sort({ read: 1, createdAt: -1 })
          .limit(limit)
          .lean(),
        Notification.countDocuments({ userId, read: false }),
      ]);

      return res.json({
        ok: true,
        notifications,
        unreadCount,
        total: notifications.length,
      });
    } catch (error) {
      console.error("Get notifications error:", error);
      return res.status(500).json({ ok: false, message: "Failed to fetch notifications." });
    }
  },

  /**
   * PATCH /api/student/notifications/:id/read & /api/notifications/:id/read
   * Mark a single notification as read
   */
  async markOneRead(req, res) {
    try {
      const userId = String(req.userId || req.user?._id || req.currentUserId);
      const { id } = req.params;

      const notification = await Notification.findOneAndUpdate(
        { _id: id, userId },
        { $set: { read: true } },
        { new: true }
      );

      if (!notification) {
        return res.status(404).json({ ok: false, message: "Notification not found." });
      }

      invalidateStudentCache(userId);
      return res.json({ ok: true, notification, message: "Notification marked as read." });
    } catch (error) {
      console.error("Mark notification read error:", error);
      return res.status(500).json({ ok: false, message: "Failed to update notification." });
    }
  },

  /**
   * PATCH /api/student/notifications/read-all & POST /api/student/notifications/read-all
   * Mark all notifications as read for current user
   */
  async markAllRead(req, res) {
    try {
      const userId = String(req.userId || req.user?._id || req.currentUserId);

      await Notification.updateMany(
        { userId, read: false },
        { $set: { read: true } }
      );

      invalidateStudentCache(userId);
      return res.json({ ok: true, message: "All notifications marked as read." });
    } catch (error) {
      console.error("Mark all read error:", error);
      return res.status(500).json({ ok: false, message: "Failed to update notifications." });
    }
  },

  /**
   * DELETE /api/student/notifications/:id
   */
  async deleteNotification(req, res) {
    try {
      const userId = String(req.userId || req.user?._id || req.currentUserId);
      const { id } = req.params;

      const deleted = await Notification.findOneAndDelete({ _id: id, userId });
      if (!deleted) {
        return res.status(404).json({ ok: false, message: "Notification not found." });
      }

      invalidateStudentCache(userId);
      return res.json({ ok: true, message: "Notification deleted." });
    } catch (error) {
      console.error("Delete notification error:", error);
      return res.status(500).json({ ok: false, message: "Failed to delete notification." });
    }
  },
};

export default studentNotificationsController;
