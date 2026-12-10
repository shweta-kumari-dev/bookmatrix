import mongoose from "mongoose";

import Notification from "../models/Notification.js";
import Borrow from "../models/Borrow.js";
import User from "../models/User.js";
import {
  calculateOverdueDays,
  getConfiguredDailyFineRate,
} from "../utils/fineUtils.js";

/**
 * Creates a notification for a list of recipients, ignoring duplicates/errors cleanly.
 */
export const createNotifications = async (items) => {
  if (!Array.isArray(items) || items.length === 0) {
    return;
  }

  try {
    await Notification.insertMany(items, { ordered: false });
  } catch (error) {
    console.error("Failed to create notifications:", error.message);
  }
};

/**
 * Helper to notify a student and all admins about a borrow/return/fine event.
 */
export const notifyBorrowEvent = async ({
  studentId,
  studentName,
  bookTitle,
  borrowId,
  type,
  studentTitle,
  studentMessage,
  adminTitle,
  adminMessage,
}) => {
  try {
    const admins = await User.find({ role: "admin" }).select("_id").lean();

    const payloads = [];

    if (studentId && studentTitle && studentMessage) {
      payloads.push({
        recipient: studentId,
        type,
        title: studentTitle,
        message: studentMessage,
        relatedBorrow: borrowId || null,
      });
    }

    if (adminTitle && adminMessage) {
      for (const admin of admins) {
        if (studentId && admin._id.toString() === studentId.toString()) {
          continue;
        }
        payloads.push({
          recipient: admin._id,
          type,
          title: adminTitle,
          message: adminMessage.replace("{student}", studentName || "A student").replace("{book}", bookTitle || "a book"),
          relatedBorrow: borrowId || null,
        });
      }
    }

    await createNotifications(payloads);
  } catch (error) {
    console.error("notifyBorrowEvent error:", error.message);
  }
};

/**
 * Ensures active overdue borrows have an overdue notification for the student and admins.
 */
export const syncOverdueNotifications = async (userId, role) => {
  try {
    const now = new Date();
    const query = {
      status: { $in: ["borrowed", "overdue"] },
      dueDate: { $lt: now },
      returnDate: null,
    };

    if (role === "student") {
      query.user = userId;
    }

    const overdueBorrows = await Borrow.find(query)
      .populate("user", "name")
      .populate("book", "title")
      .lean();

    if (overdueBorrows.length === 0) {
      return;
    }

    const borrowIds = overdueBorrows.map((b) => b._id);
    const existing = await Notification.find({
      relatedBorrow: { $in: borrowIds },
      type: "book_overdue",
      recipient: userId,
    })
      .select("relatedBorrow")
      .lean();

    const notifiedSet = new Set(
      existing.map((n) => n.relatedBorrow?.toString()).filter(Boolean)
    );

    const rate = await getConfiguredDailyFineRate();
    const toInsert = [];

    for (const borrow of overdueBorrows) {
      if (notifiedSet.has(borrow._id.toString())) {
        continue;
      }

      const days = calculateOverdueDays(borrow.dueDate, now);
      const effectiveRate =
        Number(borrow.finePerDay) > 0 ? Number(borrow.finePerDay) : rate;
      const fine = days * effectiveRate;
      const bookTitle = borrow.book?.title || "a borrowed book";
      const studentName = borrow.user?.name || "A student";

      if (role === "student") {
        toInsert.push({
          recipient: userId,
          type: "book_overdue",
          title: "Book Overdue",
          message: `"${bookTitle}" is overdue by ${days} ${
            days === 1 ? "day" : "days"
          }. Current fine: ₹${fine}. Please return it soon.`,
          relatedBorrow: borrow._id,
        });
      } else if (role === "admin") {
        toInsert.push({
          recipient: userId,
          type: "book_overdue",
          title: "Overdue Book Alert",
          message: `${studentName} has not returned "${bookTitle}" (${days} ${
            days === 1 ? "day" : "days"
          } overdue, ₹${fine} fine).`,
          relatedBorrow: borrow._id,
        });
      }
    }

    await createNotifications(toInsert);
  } catch (error) {
    console.error("syncOverdueNotifications error:", error.message);
  }
};

// ==========================================
// GET MY NOTIFICATIONS
// GET /api/notifications
// ==========================================
export const getMyNotifications = async (req, res) => {
  try {
    const userId = req.user.userId;
    const role = req.user.role;

    await syncOverdueNotifications(userId, role);

    const [notifications, unreadCount] = await Promise.all([
      Notification.find({ recipient: userId })
        .sort({ createdAt: -1 })
        .limit(25)
        .lean(),
      Notification.countDocuments({ recipient: userId, isRead: false }),
    ]);

    return res.status(200).json({
      success: true,
      unreadCount,
      notifications,
    });
  } catch (error) {
    console.error("Get notifications error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch notifications",
    });
  }
};

// ==========================================
// MARK NOTIFICATION AS READ
// PUT /api/notifications/:id/read
// ==========================================
export const markNotificationRead = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid notification ID",
      });
    }

    const notification = await Notification.findOneAndUpdate(
      { _id: id, recipient: req.user.userId },
      { $set: { isRead: true } },
      { new: true }
    );

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: "Notification not found",
      });
    }

    const unreadCount = await Notification.countDocuments({
      recipient: req.user.userId,
      isRead: false,
    });

    return res.status(200).json({
      success: true,
      unreadCount,
      notification,
    });
  } catch (error) {
    console.error("Mark notification read error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update notification",
    });
  }
};

// ==========================================
// MARK ALL NOTIFICATIONS AS READ
// PUT /api/notifications/read-all
// ==========================================
export const markAllNotificationsRead = async (req, res) => {
  try {
    await Notification.updateMany(
      { recipient: req.user.userId, isRead: false },
      { $set: { isRead: true } }
    );

    return res.status(200).json({
      success: true,
      unreadCount: 0,
      message: "All notifications marked as read",
    });
  } catch (error) {
    console.error("Mark all notifications read error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update notifications",
    });
  }
};
