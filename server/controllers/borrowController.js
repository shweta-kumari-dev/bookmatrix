import mongoose from "mongoose";

import Borrow from "../models/Borrow.js";
import Book from "../models/Book.js";
import User from "../models/User.js";
import withTransaction from "../utils/withTransaction.js";
import {
  calculateOverdueDays,
  computeBorrowFineDetails,
  enrichBorrowRecord,
  getConfiguredDailyFineRate,
} from "../utils/fineUtils.js";
import { notifyBorrowEvent } from "./notificationController.js";
import {
  sendBookIssueDecisionEmailToStudent,
  sendBookIssueRequestEmailToAdmins,
} from "../services/emailService.js";

const POPULATE_BOOK_FIELDS = "title description category coverImage";
const POPULATE_USER_FIELDS = "name email";

const processReturnBorrow = async ({
  borrowId,
  userId = null,
  isAdmin = false,
  configuredRate,
}) => {
  return withTransaction(async (session) => {
    const borrow = await Borrow.findById(borrowId).session(session);

    if (!borrow) {
      const error = new Error("Borrow record not found");
      error.statusCode = 404;
      throw error;
    }

    if (!isAdmin && borrow.user.toString() !== userId.toString()) {
      const error = new Error("You are not allowed to return this book");
      error.statusCode = 403;
      throw error;
    }

    if (borrow.status === "returned" || borrow.returnDate) {
      const error = new Error("This book has already been returned");
      error.statusCode = 400;
      throw error;
    }

    const book = await Book.findById(borrow.book).session(session);

    if (!book) {
      const error = new Error("Book not found");
      error.statusCode = 404;
      throw error;
    }

    const returnDate = new Date();
    const effectiveReturnDate = borrow.returnRequestedAt || returnDate;
    const rate =
      Number(borrow.finePerDay) > 0
        ? Number(borrow.finePerDay)
        : configuredRate;
    const overdueDays = calculateOverdueDays(
      borrow.dueDate,
      effectiveReturnDate
    );
    const fineAmount = overdueDays * rate;

    borrow.returnDate = returnDate;
    borrow.status = "returned";
    borrow.finePerDay = rate;
    borrow.fineAmount = fineAmount;
    borrow.fineStatus = fineAmount > 0 ? "pending" : "none";

    book.availableCopies = Math.min(
      book.availableCopies + 1,
      book.totalCopies
    );

    await borrow.save({ session });
    await book.save({ session });

    return borrow;
  });
};

// ==========================================
// BORROW BOOK
// POST /api/borrows
// STUDENT ONLY
// ==========================================
export const borrowBook = async (req, res) => {
  try {
    const { bookId, dueDate } = req.body;
    const userId = req.user.userId;

    if (!bookId || !dueDate) {
      return res.status(400).json({
        success: false,
        message: "Book ID and due date are required",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(bookId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid book ID",
      });
    }

    const parsedDueDate = new Date(dueDate);

    if (Number.isNaN(parsedDueDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: "Invalid due date",
      });
    }

    if (parsedDueDate <= new Date()) {
      return res.status(400).json({
        success: false,
        message: "Due date must be in the future",
      });
    }

    const configuredRate = await getConfiguredDailyFineRate();

    const borrow = await withTransaction(async (session) => {
      const now = new Date();

      const unpaidOrOverdueExists = await Borrow.exists({
        user: userId,
        $or: [
          { fineStatus: "pending" },
          {
            status: { $in: ["borrowed", "overdue"] },
            dueDate: { $lt: now },
            returnDate: null,
          },
        ],
      }).session(session);

      if (unpaidOrOverdueExists) {
        const error = new Error(
          "You have overdue books or unpaid fines. Please return overdue books and clear pending fines before borrowing again."
        );
        error.statusCode = 400;
        throw error;
      }

      // Maximum 3 active or pending-issue borrows
      const activeBorrowCount = await Borrow.countDocuments({
        user: userId,
        status: {
          $in: ["issue_requested", "borrowed", "overdue", "return_requested"],
        },
      }).session(session);

      if (activeBorrowCount >= 3) {
        const error = new Error(
          "You can have a maximum of 3 active or pending book requests at a time"
        );
        error.statusCode = 400;
        throw error;
      }

      // Check for duplicate active or pending borrow
      const existingBorrow = await Borrow.findOne({
        user: userId,
        book: bookId,
        status: {
          $in: ["issue_requested", "borrowed", "overdue", "return_requested"],
        },
      }).session(session);

      if (existingBorrow) {
        const error = new Error(
          "You already have an active borrow or pending request for this book"
        );
        error.statusCode = 400;
        throw error;
      }

      const book = await Book.findById(bookId).session(session);

      if (!book) {
        const error = new Error("Book not found");
        error.statusCode = 404;
        throw error;
      }

      if (book.availableCopies <= 0) {
        const error = new Error("This book is currently unavailable");
        error.statusCode = 400;
        throw error;
      }

      const [newBorrow] = await Borrow.create(
        [
          {
            user: userId,
            book: bookId,
            borrowDate: new Date(),
            dueDate: parsedDueDate,
            returnDate: null,
            status: "issue_requested",
            finePerDay: configuredRate,
            fineAmount: 0,
            fineStatus: "none",
          },
        ],
        { session }
      );

      return newBorrow;
    });

    const populatedBorrow = await Borrow.findById(borrow._id)
      .populate("book", "title category coverImage")
      .populate("user", POPULATE_USER_FIELDS);

    const enriched = enrichBorrowRecord(populatedBorrow, new Date(), configuredRate);
    const formattedDue = new Date(parsedDueDate).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

    await notifyBorrowEvent({
      studentId: userId,
      studentName: populatedBorrow.user?.name,
      bookTitle: populatedBorrow.book?.title,
      borrowId: populatedBorrow._id,
      type: "issue_requested",
      studentTitle: "Issue Request Sent",
      studentMessage: `Your request to borrow "${populatedBorrow.book?.title || "Book"}" (due ${formattedDue}) is awaiting admin approval.`,
      adminTitle: "Book Issue Requested",
      adminMessage: `{student} requested to borrow "{book}" (due ${formattedDue}). Please approve or reject.`,
    });

    // Send email notification to admin(s) without blocking response on SMTP latency
    User.find({ role: "admin" })
      .select("email")
      .lean()
      .then((admins) => {
        const adminEmails = [
          ...admins.map((a) => a.email),
          process.env.ADMIN_EMAIL,
        ].filter(Boolean);

        return sendBookIssueRequestEmailToAdmins({
          adminEmails,
          studentName: populatedBorrow.user?.name || "Student",
          studentEmail: populatedBorrow.user?.email || "",
          bookTitle: populatedBorrow.book?.title || "Book",
          dueDate: parsedDueDate,
        });
      })
      .catch((emailError) => {
        console.error("Failed to send issue request email to admin:", emailError.message);
      });

    return res.status(201).json({
      success: true,
      message: "Book issue request sent to admin for approval",
      borrow: enriched,
    });
  } catch (error) {
    console.error("Borrow book error:", error);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode
        ? error.message
        : "Something went wrong while borrowing the book",
    });
  }
};

// ==========================================
// GET MY BORROWED BOOKS
// GET /api/borrows/my
// STUDENT ONLY
// ==========================================
export const getMyBorrows = async (req, res) => {
  try {
    const userId = req.user.userId;

    const borrows = await Borrow.find({ user: userId })
      .populate("book", POPULATE_BOOK_FIELDS)
      .populate("fineWaivedBy", "name")
      .sort({ borrowDate: -1 });

    const now = new Date();
    const dailyFineRate = await getConfiguredDailyFineRate();
    const updatedBorrows = borrows.map((borrow) =>
      enrichBorrowRecord(borrow, now, dailyFineRate)
    );

    return res.status(200).json({
      success: true,
      count: updatedBorrows.length,
      dailyFineRate,
      borrows: updatedBorrows,
    });
  } catch (error) {
    console.error("Get my borrows error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch your borrowed books",
    });
  }
};

// ==========================================
// REQUEST BOOK RETURN
// PUT /api/borrows/:id/return
// STUDENT ONLY
// ==========================================
export const returnBook = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.userId;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid borrow ID",
      });
    }

    const borrow = await Borrow.findById(id);

    if (!borrow) {
      return res.status(404).json({
        success: false,
        message: "Borrow record not found",
      });
    }

    if (borrow.user.toString() !== userId.toString()) {
      return res.status(403).json({
        success: false,
        message: "You are not allowed to return this book",
      });
    }

    if (borrow.status === "returned" || borrow.returnDate) {
      return res.status(400).json({
        success: false,
        message: "This book has already been returned",
      });
    }

    if (borrow.status === "return_requested") {
      return res.status(400).json({
        success: false,
        message: "Return request already submitted and awaiting admin confirmation",
      });
    }

    borrow.status = "return_requested";
    borrow.returnRequestedAt = new Date();
    borrow.returnRejectedAt = null;
    borrow.returnRejectionReason = "";
    await borrow.save();

    const configuredRate = await getConfiguredDailyFineRate();
    const populatedBorrow = await Borrow.findById(borrow._id)
      .populate("book", "title category coverImage")
      .populate("user", POPULATE_USER_FIELDS);

    const enriched = enrichBorrowRecord(
      populatedBorrow,
      new Date(),
      configuredRate
    );

    await notifyBorrowEvent({
      studentId: populatedBorrow.user?._id || userId,
      studentName: populatedBorrow.user?.name,
      bookTitle: populatedBorrow.book?.title,
      borrowId: populatedBorrow._id,
      type: "return_requested",
      studentTitle: "Return Request Sent",
      studentMessage: `Your return request for "${
        populatedBorrow.book?.title || "Book"
      }" is awaiting admin confirmation.`,
      adminTitle: "Book Return Requested",
      adminMessage: `{student} requested to return "{book}". Please confirm receipt.`,
    });

    return res.status(200).json({
      success: true,
      message: "Return request submitted. Waiting for admin confirmation.",
      borrow: enriched,
    });
  } catch (error) {
    console.error("Return book request error:", error);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode
        ? error.message
        : "Something went wrong while requesting book return",
    });
  }
};

// ==========================================
// GET ALL BORROWS
// GET /api/borrows
// ADMIN ONLY
// ==========================================
export const getAllBorrows = async (req, res) => {
  try {
    const borrows = await Borrow.find()
      .populate("user", POPULATE_USER_FIELDS)
      .populate("book", "title category coverImage")
      .populate("fineWaivedBy", "name")
      .sort({ borrowDate: -1 });

    const now = new Date();
    const dailyFineRate = await getConfiguredDailyFineRate();
    const updatedBorrows = borrows.map((borrow) =>
      enrichBorrowRecord(borrow, now, dailyFineRate)
    );

    return res.status(200).json({
      success: true,
      count: updatedBorrows.length,
      dailyFineRate,
      borrows: updatedBorrows,
    });
  } catch (error) {
    console.error("Get all borrows error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch borrow records",
    });
  }
};

// ==========================================
// ADMIN RETURN BOOK
// PUT /api/borrows/:id/return
// ADMIN ONLY
// ==========================================
export const adminReturnBook = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid borrow ID",
      });
    }

    const configuredRate = await getConfiguredDailyFineRate();
    const returnedBorrow = await processReturnBorrow({
      borrowId: id,
      isAdmin: true,
      configuredRate,
    });

    const populatedBorrow = await Borrow.findById(returnedBorrow._id)
      .populate("book", "title category coverImage")
      .populate("user", POPULATE_USER_FIELDS);

    const enriched = enrichBorrowRecord(populatedBorrow);

    await notifyBorrowEvent({
      studentId: populatedBorrow.user?._id || req.user.userId,
      studentName: populatedBorrow.user?.name,
      bookTitle: populatedBorrow.book?.title,
      borrowId: populatedBorrow._id,
      type: "book_returned",
      studentTitle: "Book Returned",
      studentMessage:
        enriched.fineAmount > 0
          ? `You returned "${populatedBorrow.book?.title || "Book"}". An overdue fine of ₹${enriched.fineAmount} applies.`
          : `You returned "${populatedBorrow.book?.title || "Book"}" on time.`,
      adminTitle: "Book Returned",
      adminMessage:
        enriched.fineAmount > 0
          ? `{student} returned "{book}" with an overdue fine of ₹${enriched.fineAmount}.`
          : `{student} returned "{book}" on time.`,
    });

    return res.status(200).json({
      success: true,
      message:
        enriched.fineAmount > 0
          ? `Book returned. An overdue fine of ${enriched.fineAmount} applies.`
          : "Book returned successfully",
      borrow: enriched,
    });
  } catch (error) {
    console.error("Admin return book error:", error);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode
        ? error.message
        : "Something went wrong while returning the book",
    });
  }
};

// ==========================================
// PAY OVERDUE FINE
// PUT /api/borrows/:id/pay-fine
// STUDENT (OWN) OR ADMIN (ANY)
// ==========================================
export const payBorrowFine = async (req, res) => {
  try {
    const { id } = req.params;
    const isAdmin = req.user.role === "admin";

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid borrow ID",
      });
    }

    const borrow = await Borrow.findById(id);

    if (!borrow) {
      return res.status(404).json({
        success: false,
        message: "Borrow record not found",
      });
    }

    if (!isAdmin && borrow.user.toString() !== req.user.userId.toString()) {
      return res.status(403).json({
        success: false,
        message: "You are not allowed to pay the fine for this record",
      });
    }

    if (borrow.status !== "returned" && !borrow.returnDate) {
      return res.status(400).json({
        success: false,
        message: "Please return the book before settling the overdue fine",
      });
    }

    const configuredRate = await getConfiguredDailyFineRate();
    const fineDetails = computeBorrowFineDetails(
      borrow,
      new Date(),
      configuredRate
    );

    if (fineDetails.fineAmount <= 0 || fineDetails.remainingFine <= 0) {
      return res.status(400).json({
        success: false,
        message: "There is no pending fine on this borrow record",
      });
    }

    const note =
      typeof req.body?.note === "string"
        ? req.body.note.trim().slice(0, 500)
        : "";

    borrow.finePerDay = fineDetails.finePerDay;
    borrow.fineAmount = fineDetails.fineAmount;
    borrow.finePaidAmount =
      fineDetails.finePaidAmount + fineDetails.remainingFine;
    borrow.fineStatus = "paid";
    borrow.finePaidAt = new Date();
    if (note) {
      borrow.finePaymentNote = note;
    }

    await borrow.save();

    const populatedBorrow = await Borrow.findById(borrow._id)
      .populate("book", "title category coverImage")
      .populate("user", POPULATE_USER_FIELDS)
      .populate("fineWaivedBy", "name");

    await notifyBorrowEvent({
      studentId: populatedBorrow.user?._id,
      studentName: populatedBorrow.user?.name,
      bookTitle: populatedBorrow.book?.title,
      borrowId: populatedBorrow._id,
      type: "fine_paid",
      studentTitle: "Fine Paid",
      studentMessage: `Fine of ₹${fineDetails.remainingFine} paid for "${populatedBorrow.book?.title || "Book"}".`,
      adminTitle: "Fine Payment Recorded",
      adminMessage: `{student} paid ₹${fineDetails.remainingFine} fine for "{book}".`,
    });

    return res.status(200).json({
      success: true,
      message: "Fine paid successfully",
      borrow: enrichBorrowRecord(populatedBorrow),
    });
  } catch (error) {
    console.error("Pay borrow fine error:", error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong while recording the fine payment",
    });
  }
};

// ==========================================
// WAIVE OVERDUE FINE
// PUT /api/borrows/:id/waive-fine
// ADMIN ONLY
// ==========================================
export const waiveBorrowFine = async (req, res) => {
  try {
    const { id } = req.params;
    const { waiveType = "full", amount, reason = "" } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid borrow ID",
      });
    }

    const borrow = await Borrow.findById(id);

    if (!borrow) {
      return res.status(404).json({
        success: false,
        message: "Borrow record not found",
      });
    }

    if (borrow.status !== "returned" && !borrow.returnDate) {
      return res.status(400).json({
        success: false,
        message: "Please return the book before waiving its overdue fine",
      });
    }

    const configuredRate = await getConfiguredDailyFineRate();
    const fineDetails = computeBorrowFineDetails(
      borrow,
      new Date(),
      configuredRate
    );

    if (fineDetails.fineAmount <= 0 || fineDetails.remainingFine <= 0) {
      return res.status(400).json({
        success: false,
        message: "There is no pending fine to waive on this borrow record",
      });
    }

    let waiveValue = fineDetails.remainingFine;

    if (waiveType === "partial") {
      const parsedAmount = Number(amount);

      if (
        !Number.isFinite(parsedAmount) ||
        parsedAmount <= 0 ||
        parsedAmount > fineDetails.remainingFine
      ) {
        return res.status(400).json({
          success: false,
          message: `Partial waive amount must be between 1 and ${fineDetails.remainingFine}`,
        });
      }

      waiveValue = Math.round(parsedAmount * 100) / 100;
    }

    borrow.finePerDay = fineDetails.finePerDay;
    borrow.fineAmount = fineDetails.fineAmount;
    borrow.waivedAmount = fineDetails.waivedAmount + waiveValue;

    const newRemaining = Math.max(
      borrow.fineAmount - borrow.waivedAmount - fineDetails.finePaidAmount,
      0
    );

    if (newRemaining === 0) {
      borrow.fineStatus =
        fineDetails.finePaidAmount > 0 ? "paid" : "waived";
    } else {
      borrow.fineStatus = "pending";
    }

    borrow.fineWaivedAt = new Date();
    borrow.fineWaivedBy = req.user.userId;
    borrow.fineWaiveReason =
      typeof reason === "string" ? reason.trim().slice(0, 500) : "";

    await borrow.save();

    const populatedBorrow = await Borrow.findById(borrow._id)
      .populate("book", "title category coverImage")
      .populate("user", POPULATE_USER_FIELDS)
      .populate("fineWaivedBy", "name");

    await notifyBorrowEvent({
      studentId: populatedBorrow.user?._id,
      studentName: populatedBorrow.user?.name,
      bookTitle: populatedBorrow.book?.title,
      borrowId: populatedBorrow._id,
      type: "fine_waived",
      studentTitle: "Fee Waived",
      studentMessage:
        newRemaining === 0
          ? `Your overdue fine for "${populatedBorrow.book?.title || "Book"}" has been waived.`
          : `₹${waiveValue} of your overdue fine for "${populatedBorrow.book?.title || "Book"}" was waived.`,
      adminTitle: null,
      adminMessage: null,
    });

    return res.status(200).json({
      success: true,
      message:
        newRemaining === 0
          ? "Fine waived completely"
          : `Partial fee waiver of ${waiveValue} applied`,
      borrow: enrichBorrowRecord(populatedBorrow),
    });
  } catch (error) {
    console.error("Waive borrow fine error:", error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong while waiving the fine",
    });
  }
};

// ==========================================
// APPROVE BOOK ISSUE REQUEST
// PUT /api/borrows/:id/approve-issue
// ADMIN ONLY
// ==========================================
export const approveIssueRequest = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid borrow ID",
      });
    }

    const configuredRate = await getConfiguredDailyFineRate();

    const approvedBorrow = await withTransaction(async (session) => {
      const borrow = await Borrow.findById(id).session(session);

      if (!borrow) {
        const error = new Error("Borrow request not found");
        error.statusCode = 404;
        throw error;
      }

      if (borrow.status !== "issue_requested") {
        const error = new Error(
          "Only pending issue requests can be approved"
        );
        error.statusCode = 400;
        throw error;
      }

      const now = new Date();

      if (borrow.dueDate <= now) {
        const error = new Error(
          "The requested due date has already passed. Please reject this request."
        );
        error.statusCode = 400;
        throw error;
      }

      const activeBorrowCount = await Borrow.countDocuments({
        user: borrow.user,
        status: { $in: ["borrowed", "overdue", "return_requested"] },
      }).session(session);

      if (activeBorrowCount >= 3) {
        const error = new Error(
          "This student already has 3 active borrowed books"
        );
        error.statusCode = 400;
        throw error;
      }

      const book = await Book.findById(borrow.book).session(session);

      if (!book) {
        const error = new Error("Book not found");
        error.statusCode = 404;
        throw error;
      }

      if (book.availableCopies <= 0) {
        const error = new Error("No copies of this book are currently available");
        error.statusCode = 400;
        throw error;
      }

      book.availableCopies -= 1;
      await book.save({ session });

      borrow.status = "borrowed";
      borrow.borrowDate = now;
      borrow.approvedAt = now;
      borrow.finePerDay = configuredRate;
      await borrow.save({ session });

      return borrow;
    });

    const populatedBorrow = await Borrow.findById(approvedBorrow._id)
      .populate("book", "title category coverImage")
      .populate("user", POPULATE_USER_FIELDS);

    const enriched = enrichBorrowRecord(
      populatedBorrow,
      new Date(),
      configuredRate
    );

    const formattedDue = new Date(populatedBorrow.dueDate).toLocaleDateString(
      "en-IN",
      {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }
    );

    await notifyBorrowEvent({
      studentId: populatedBorrow.user?._id,
      studentName: populatedBorrow.user?.name,
      bookTitle: populatedBorrow.book?.title,
      borrowId: populatedBorrow._id,
      type: "issue_approved",
      studentTitle: "Book Issue Approved",
      studentMessage: `Your request for "${
        populatedBorrow.book?.title || "Book"
      }" was approved. Due on ${formattedDue}.`,
      adminTitle: "Issue Request Approved",
      adminMessage: `Approved {student}'s request to borrow "{book}".`,
    });

    sendBookIssueDecisionEmailToStudent({
      email: populatedBorrow.user?.email,
      name: populatedBorrow.user?.name || "Student",
      bookTitle: populatedBorrow.book?.title || "Book",
      approved: true,
      dueDate: populatedBorrow.dueDate,
    }).catch((emailError) => {
      console.error("Failed to send issue approval email:", emailError.message);
    });

    return res.status(200).json({
      success: true,
      message: "Book issue request approved and book issued",
      borrow: enriched,
    });
  } catch (error) {
    console.error("Approve issue request error:", error);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode
        ? error.message
        : "Something went wrong while approving the issue request",
    });
  }
};

// ==========================================
// REJECT BOOK ISSUE REQUEST
// PUT /api/borrows/:id/reject-issue
// ADMIN ONLY
// ==========================================
export const rejectIssueRequest = async (req, res) => {
  try {
    const { id } = req.params;
    const reason =
      typeof req.body?.reason === "string"
        ? req.body.reason.trim().slice(0, 500)
        : "";

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid borrow ID",
      });
    }

    const borrow = await Borrow.findById(id);

    if (!borrow) {
      return res.status(404).json({
        success: false,
        message: "Borrow request not found",
      });
    }

    if (borrow.status !== "issue_requested") {
      return res.status(400).json({
        success: false,
        message: "Only pending issue requests can be rejected",
      });
    }

    borrow.status = "rejected";
    borrow.rejectedAt = new Date();
    borrow.rejectionReason = reason;
    await borrow.save();

    const configuredRate = await getConfiguredDailyFineRate();
    const populatedBorrow = await Borrow.findById(borrow._id)
      .populate("book", "title category coverImage")
      .populate("user", POPULATE_USER_FIELDS);

    const enriched = enrichBorrowRecord(
      populatedBorrow,
      new Date(),
      configuredRate
    );

    await notifyBorrowEvent({
      studentId: populatedBorrow.user?._id,
      studentName: populatedBorrow.user?.name,
      bookTitle: populatedBorrow.book?.title,
      borrowId: populatedBorrow._id,
      type: "issue_rejected",
      studentTitle: "Book Issue Rejected",
      studentMessage: reason
        ? `Your request for "${
            populatedBorrow.book?.title || "Book"
          }" was rejected: ${reason}`
        : `Your request for "${
            populatedBorrow.book?.title || "Book"
          }" was rejected by the admin.`,
      adminTitle: "Issue Request Rejected",
      adminMessage: `Rejected {student}'s request to borrow "{book}".`,
    });

    sendBookIssueDecisionEmailToStudent({
      email: populatedBorrow.user?.email,
      name: populatedBorrow.user?.name || "Student",
      bookTitle: populatedBorrow.book?.title || "Book",
      approved: false,
      reason,
    }).catch((emailError) => {
      console.error("Failed to send issue rejection email:", emailError.message);
    });

    return res.status(200).json({
      success: true,
      message: "Book issue request rejected",
      borrow: enriched,
    });
  } catch (error) {
    console.error("Reject issue request error:", error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong while rejecting the issue request",
    });
  }
};

// ==========================================
// REJECT BOOK RETURN REQUEST
// PUT /api/borrows/:id/reject-return
// ADMIN ONLY
// ==========================================
export const rejectReturnRequest = async (req, res) => {
  try {
    const { id } = req.params;
    const reason =
      typeof req.body?.reason === "string"
        ? req.body.reason.trim().slice(0, 500)
        : "";

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid borrow ID",
      });
    }

    const borrow = await Borrow.findById(id);

    if (!borrow) {
      return res.status(404).json({
        success: false,
        message: "Borrow record not found",
      });
    }

    if (borrow.status !== "return_requested") {
      return res.status(400).json({
        success: false,
        message: "Only pending return requests can be rejected",
      });
    }

    const now = new Date();
    borrow.status = borrow.dueDate < now ? "overdue" : "borrowed";
    borrow.returnRequestedAt = null;
    borrow.returnRejectedAt = now;
    borrow.returnRejectionReason = reason;
    await borrow.save();

    const configuredRate = await getConfiguredDailyFineRate();
    const populatedBorrow = await Borrow.findById(borrow._id)
      .populate("book", "title category coverImage")
      .populate("user", POPULATE_USER_FIELDS);

    const enriched = enrichBorrowRecord(populatedBorrow, now, configuredRate);

    await notifyBorrowEvent({
      studentId: populatedBorrow.user?._id,
      studentName: populatedBorrow.user?.name,
      bookTitle: populatedBorrow.book?.title,
      borrowId: populatedBorrow._id,
      type: "return_rejected",
      studentTitle: "Return Request Rejected",
      studentMessage: reason
        ? `Your return request for "${
            populatedBorrow.book?.title || "Book"
          }" was rejected: ${reason}`
        : `Your return request for "${
            populatedBorrow.book?.title || "Book"
          }" was rejected because the book was not handed over.`,
      adminTitle: "Return Request Rejected",
      adminMessage: `Rejected {student}'s return request for "{book}".`,
    });

    return res.status(200).json({
      success: true,
      message: "Book return request rejected",
      borrow: enriched,
    });
  } catch (error) {
    console.error("Reject return request error:", error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong while rejecting the return request",
    });
  }
};
