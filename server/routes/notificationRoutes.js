import express from "express";

import {
  getMyNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from "../controllers/notificationController.js";

import authMiddleware from "../middleware/authMiddleware.js";
import asyncHandler from "../utils/asyncHandler.js";

const router = express.Router();

router.get("/", authMiddleware, asyncHandler(getMyNotifications));
router.put("/read-all", authMiddleware, asyncHandler(markAllNotificationsRead));
router.put("/:id/read", authMiddleware, asyncHandler(markNotificationRead));

export default router;
