import express from "express";

import {
  getDashboardStats,
  updateDailyFineRate,
} from "../controllers/adminController.js";

import authMiddleware from "../middleware/authMiddleware.js";
import roleMiddleware from "../middleware/roleMiddleware.js";
import asyncHandler from "../utils/asyncHandler.js";

const router = express.Router();

// Admin dashboard statistics
router.get(
  "/dashboard",
  authMiddleware,
  roleMiddleware("admin"),
  asyncHandler(getDashboardStats)
);

// Admin update daily overdue fine rate
router.put(
  "/settings/fine-rate",
  authMiddleware,
  roleMiddleware("admin"),
  asyncHandler(updateDailyFineRate)
);

export default router;
