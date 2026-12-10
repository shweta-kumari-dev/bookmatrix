import express from "express";

import {
  borrowBook,
  getMyBorrows,
  returnBook,
  getAllBorrows,
  adminReturnBook,
  payBorrowFine,
  waiveBorrowFine,
  approveIssueRequest,
  rejectIssueRequest,
  rejectReturnRequest,
} from "../controllers/borrowController.js";

import authMiddleware from "../middleware/authMiddleware.js";
import roleMiddleware from "../middleware/roleMiddleware.js";
import asyncHandler from "../utils/asyncHandler.js";

const router = express.Router();

// Student: borrow a book
router.post(
  "/",
  authMiddleware,
  roleMiddleware("student"),
  asyncHandler(borrowBook)
);

// Student: get own borrowing history
router.get(
  "/my",
  authMiddleware,
  roleMiddleware("student"),
  asyncHandler(getMyBorrows)
);

// Admin: get all borrowing records
router.get(
  "/",
  authMiddleware,
  roleMiddleware("admin"),
  asyncHandler(getAllBorrows)
);

// Student/Admin: return a book
router.put(
  "/:id/return",
  authMiddleware,
  roleMiddleware("student", "admin"),
  asyncHandler(async (req, res, next) => {
    if (req.user.role === "admin") {
      return adminReturnBook(req, res, next);
    }

    return returnBook(req, res, next);
  })
);

// Student/Admin: pay or mark fine as paid
router.put(
  "/:id/pay-fine",
  authMiddleware,
  roleMiddleware("student", "admin"),
  asyncHandler(payBorrowFine)
);

// Admin: waive overdue fine (full or partial)
router.put(
  "/:id/waive-fine",
  authMiddleware,
  roleMiddleware("admin"),
  asyncHandler(waiveBorrowFine)
);

// Admin: approve student book issue request
router.put(
  "/:id/approve-issue",
  authMiddleware,
  roleMiddleware("admin"),
  asyncHandler(approveIssueRequest)
);

// Admin: reject student book issue request
router.put(
  "/:id/reject-issue",
  authMiddleware,
  roleMiddleware("admin"),
  asyncHandler(rejectIssueRequest)
);

// Admin: reject student book return request
router.put(
  "/:id/reject-return",
  authMiddleware,
  roleMiddleware("admin"),
  asyncHandler(rejectReturnRequest)
);

export default router;
