import User from "../models/User.js";
import Book from "../models/Book.js";
import Borrow from "../models/Borrow.js";
import LibrarySettings from "../models/LibrarySettings.js";
import {
  calculateOverdueDays,
  computeBorrowFineDetails,
  getConfiguredDailyFineRate,
} from "../utils/fineUtils.js";

// ==========================================
// GET ADMIN DASHBOARD
// GET /api/admin/dashboard
// ADMIN ONLY
// ==========================================
export const getDashboardStats = async (req, res) => {
  try {
    const now = new Date();

    // ------------------------------------------
    // Basic counts
    // ------------------------------------------
    const [
      totalBooks,
      totalStudents,
      totalUsers,
      activeBorrows,
      overdueBorrows,
    ] = await Promise.all([
      Book.countDocuments(),

      User.countDocuments({
        role: "student",
      }),

      User.countDocuments(),

      Borrow.countDocuments({
        status: { $in: ["borrowed", "overdue", "return_requested"] },
      }),

      Borrow.countDocuments({
        status: { $in: ["borrowed", "overdue", "return_requested"] },
        dueDate: { $lt: now },
        returnDate: null,
      }),
    ]);

    // ------------------------------------------
    // Total physical copies
    // ------------------------------------------
    const copyStats = await Book.aggregate([
      {
        $group: {
          _id: null,
          totalCopies: {
            $sum: "$totalCopies",
          },
          availableCopies: {
            $sum: "$availableCopies",
          },
        },
      },
    ]);

    const totalCopies = copyStats[0]?.totalCopies || 0;
    const availableCopies = copyStats[0]?.availableCopies || 0;

    const borrowedCopies = Math.max(
      totalCopies - availableCopies,
      0
    );

    // ------------------------------------------
    // Recent borrow activity
    // ------------------------------------------
    const recentBorrows = await Borrow.find({
      status: { $ne: "rejected" },
    })
      .populate("user", "name email")
      .populate("book", "title category")
      .sort({ createdAt: -1 })
      .limit(15);

    // Exclude records whose book or user was deleted, and convert stale borrowed records to overdue
    const recentActivity = recentBorrows
      .filter((borrow) => Boolean(borrow.book) && Boolean(borrow.user))
      .slice(0, 10)
      .map((borrow) => {
        const borrowData = borrow.toObject();

        if (
          borrowData.status === "borrowed" &&
          borrowData.dueDate < now &&
          !borrowData.returnDate
        ) {
          borrowData.status = "overdue";
        }

        return borrowData;
      });

    // ------------------------------------------
    // Popular books
    // ------------------------------------------
    const popularBooks = await Borrow.aggregate([
      {
        $match: {
          status: {
            $in: ["borrowed", "return_requested", "returned", "overdue"],
          },
        },
      },
      {
        $group: {
          _id: "$book",
          borrowCount: {
            $sum: 1,
          },
        },
      },
      {
        $sort: {
          borrowCount: -1,
        },
      },
      {
        $lookup: {
          from: "books",
          localField: "_id",
          foreignField: "_id",
          as: "book",
        },
      },
      {
        $unwind: "$book",
      },
      {
        $limit: 5,
      },
      {
        $project: {
          _id: 0,
          bookId: "$_id",
          borrowCount: 1,
          title: "$book.title",
          category: "$book.category",
          coverImage: "$book.coverImage",
        },
      },
    ]);

    // ------------------------------------------
    // Category distribution
    // ------------------------------------------
    const categoryStats = await Book.aggregate([
      {
        $group: {
          _id: "$category",
          bookCount: {
            $sum: 1,
          },
          totalCopies: {
            $sum: "$totalCopies",
          },
          availableCopies: {
            $sum: "$availableCopies",
          },
        },
      },
      {
        $sort: {
          bookCount: -1,
        },
      },
    ]);

    // ------------------------------------------
    // Fine statistics (pending, collected, waived)
    // ------------------------------------------
    const fineBorrows = await Borrow.find({
      $or: [
        { fineAmount: { $gt: 0 } },
        { fineStatus: { $in: ["pending", "paid", "waived"] } },
        {
          status: { $in: ["borrowed", "overdue"] },
          dueDate: { $lt: now },
          returnDate: null,
        },
      ],
    }).lean();

    const dailyFineRate = await getConfiguredDailyFineRate();

    let totalPendingFines = 0;
    let totalCollectedFines = 0;
    let totalWaivedFines = 0;
    let pendingFineCount = 0;

    for (const borrow of fineBorrows) {
      const details = computeBorrowFineDetails(borrow, now, dailyFineRate);
      totalPendingFines += details.remainingFine;
      totalCollectedFines += details.finePaidAmount;
      totalWaivedFines += details.waivedAmount;

      if (details.remainingFine > 0) {
        pendingFineCount += 1;
      }
    }

    return res.status(200).json({
      success: true,

      stats: {
        totalBooks,
        totalStudents,
        totalUsers,
        activeBorrows,
        overdueBorrows,
        totalCopies,
        availableCopies,
        borrowedCopies,
        totalPendingFines,
        totalCollectedFines,
        totalWaivedFines,
        pendingFineCount,
        dailyFineRate,
      },

      recentActivity,

      popularBooks,

      categoryStats,
    });
  } catch (error) {
    console.error("Admin dashboard error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch dashboard statistics",
    });
  }
};

// ==========================================
// UPDATE DAILY FINE RATE
// PUT /api/admin/settings/fine-rate
// ADMIN ONLY
// ==========================================
export const updateDailyFineRate = async (req, res) => {
  try {
    const parsedRate = Number(req.body?.dailyFineRate);

    if (
      !Number.isFinite(parsedRate) ||
      parsedRate < 1 ||
      parsedRate > 10000
    ) {
      return res.status(400).json({
        success: false,
        message: "Daily fine rate must be a number between 1 and 10000",
      });
    }

    const roundedRate = Math.round(parsedRate * 100) / 100;

    const settings = await LibrarySettings.findOneAndUpdate(
      { key: "default" },
      {
        $set: {
          dailyFineRate: roundedRate,
          updatedBy: req.user.userId,
        },
      },
      {
        new: true,
        upsert: true,
        runValidators: true,
      }
    );

    // Apply the new daily rate to all active borrows and unsettled (pending) fines
    const activeUpdateResult = await Borrow.updateMany(
      { status: { $in: ["borrowed", "overdue", "return_requested"] } },
      { $set: { finePerDay: roundedRate } }
    );

    const pendingReturnedBorrows = await Borrow.find({
      status: "returned",
      fineStatus: "pending",
    });

    let updatedPendingCount = 0;

    for (const borrow of pendingReturnedBorrows) {
      const overdueDays = calculateOverdueDays(
        borrow.dueDate,
        borrow.returnRequestedAt || borrow.returnDate
      );
      const newFineAmount = overdueDays * roundedRate;
      const waived = Math.min(Number(borrow.waivedAmount || 0), newFineAmount);
      const paid = Math.min(
        Number(borrow.finePaidAmount || 0),
        Math.max(newFineAmount - waived, 0)
      );
      const remaining = Math.max(newFineAmount - waived - paid, 0);

      borrow.finePerDay = roundedRate;
      borrow.fineAmount = newFineAmount;
      if (remaining === 0 && newFineAmount > 0) {
        borrow.fineStatus = paid > 0 ? "paid" : "waived";
      } else if (newFineAmount === 0) {
        borrow.fineStatus = "none";
      }

      await borrow.save();
      updatedPendingCount += 1;
    }

    const updatedRecordsCount =
      (activeUpdateResult.modifiedCount || 0) + updatedPendingCount;

    return res.status(200).json({
      success: true,
      message: `Daily fine rate updated to ₹${settings.dailyFineRate}/day and applied to ${updatedRecordsCount} existing record(s).`,
      dailyFineRate: settings.dailyFineRate,
      updatedRecordsCount,
    });
  } catch (error) {
    console.error("Update daily fine rate error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update daily fine rate",
    });
  }
};