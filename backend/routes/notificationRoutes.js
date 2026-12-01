import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import Notification from "../models/Notification.js";

const router = Router();

router.use(requireAuth);

router.use((req, res, next) => {
  req.currentUserId = req.userId || req.user?._id;
  next();
});

// ── GET /api/notifications ────────────────────────────────────────────────
// Get current user's notifications (unread first, limit 50)
router.get("/", async (req, res) => {
  try {
    const notifications = await Notification.find({ userId: req.currentUserId })
      .sort({ read: 1, createdAt: -1 })
      .limit(50);

    res.json({ notifications });
  } catch (error) {
    console.error("Get notifications error:", error);
    res.status(500).json({ message: "Failed to fetch notifications." });
  }
});

// ── PATCH /api/notifications/read-all ────────────────────────────────────
// Mark all notifications as read (must be before /:id/read)
router.patch("/read-all", async (req, res) => {
  try {
    await Notification.updateMany(
      { userId: req.currentUserId, read: false },
      { $set: { read: true } }
    );

    res.json({ message: "All notifications marked as read." });
  } catch (error) {
    console.error("Read-all notifications error:", error);
    res.status(500).json({ message: "Failed to update notifications." });
  }
});

// ── PATCH /api/notifications/:id/read ────────────────────────────────────
// Mark one notification as read
router.patch("/:id/read", async (req, res) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.currentUserId },
      { $set: { read: true } },
      { new: true }
    );

    if (!notification) {
      return res.status(404).json({ message: "Notification not found." });
    }

    res.json({ notification });
  } catch (error) {
    console.error("Mark read error:", error);
    res.status(500).json({ message: "Failed to update notification." });
  }
});

export default router;
