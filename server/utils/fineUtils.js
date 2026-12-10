import LibrarySettings from "../models/LibrarySettings.js";

const MS_PER_DAY = 1000 * 60 * 60 * 24;
const DEFAULT_DAILY_FINE_RATE = 10;

/**
 * Returns the environment-configured or default daily overdue fine rate.
 */
export const getDailyFineRate = () => {
  const configured = Number(process.env.DAILY_FINE_RATE);

  if (Number.isFinite(configured) && configured > 0) {
    return configured;
  }

  return DEFAULT_DAILY_FINE_RATE;
};

/**
 * Returns the admin-configured daily fine rate from DB, falling back to env/default.
 */
export const getConfiguredDailyFineRate = async () => {
  try {
    const settings = await LibrarySettings.findOne({ key: "default" })
      .select("dailyFineRate")
      .lean();

    const dbRate = Number(settings?.dailyFineRate);

    if (Number.isFinite(dbRate) && dbRate > 0) {
      return dbRate;
    }
  } catch (error) {
    console.error("Failed to read LibrarySettings dailyFineRate:", error.message);
  }

  return getDailyFineRate();
};

/**
 * Calculates full/partial overdue days (minimum 1 day once past dueDate).
 */
export const calculateOverdueDays = (dueDate, referenceDate = new Date()) => {
  if (!dueDate) {
    return 0;
  }

  const due = new Date(dueDate);
  const ref = new Date(referenceDate);

  if (Number.isNaN(due.getTime()) || Number.isNaN(ref.getTime())) {
    return 0;
  }

  const diffMs = ref.getTime() - due.getTime();

  if (diffMs <= 0) {
    return 0;
  }

  return Math.max(1, Math.ceil(diffMs / MS_PER_DAY));
};

/**
 * Computes consistent fine breakdown for both active overdue and returned borrows.
 */
export const computeBorrowFineDetails = (
  borrow,
  now = new Date(),
  defaultRate = null
) => {
  const fallbackRate =
    Number.isFinite(Number(defaultRate)) && Number(defaultRate) > 0
      ? Number(defaultRate)
      : getDailyFineRate();

  const finePerDay =
    Number(borrow.finePerDay) > 0 ? Number(borrow.finePerDay) : fallbackRate;

  if (
    borrow.status === "issue_requested" ||
    borrow.status === "rejected"
  ) {
    return {
      overdueDays: 0,
      finePerDay,
      fineAmount: 0,
      waivedAmount: 0,
      finePaidAmount: 0,
      remainingFine: 0,
      fineStatus: "none",
    };
  }

  const isReturned =
    borrow.status === "returned" || Boolean(borrow.returnDate);

  const isReturnRequested = borrow.status === "return_requested";

  const overdueDays = isReturned
    ? calculateOverdueDays(
        borrow.dueDate,
        borrow.returnRequestedAt || borrow.returnDate || now
      )
    : isReturnRequested && borrow.returnRequestedAt
      ? calculateOverdueDays(borrow.dueDate, borrow.returnRequestedAt)
      : calculateOverdueDays(borrow.dueDate, now);

  const storedFine = Number(borrow.fineAmount || 0);
  const assessedFine = isReturned
    ? storedFine > 0
      ? storedFine
      : overdueDays * finePerDay
    : overdueDays * finePerDay;

  const waivedAmount = Math.min(
    Math.max(Number(borrow.waivedAmount || 0), 0),
    assessedFine
  );

  const finePaidAmount = Math.min(
    Math.max(Number(borrow.finePaidAmount || 0), 0),
    Math.max(assessedFine - waivedAmount, 0)
  );

  const remainingFine = Math.max(
    assessedFine - waivedAmount - finePaidAmount,
    0
  );

  let fineStatus = "none";

  if (assessedFine > 0) {
    if (remainingFine === 0) {
      if (waivedAmount >= assessedFine && finePaidAmount === 0) {
        fineStatus = "waived";
      } else if (borrow.fineStatus === "waived" && finePaidAmount === 0) {
        fineStatus = "waived";
      } else {
        fineStatus = "paid";
      }
    } else {
      fineStatus = "pending";
    }
  }

  return {
    overdueDays,
    finePerDay,
    fineAmount: assessedFine,
    waivedAmount,
    finePaidAmount,
    remainingFine,
    fineStatus,
  };
};

/**
 * Attaches live/computed status and fine fields onto a plain borrow object.
 */
export const enrichBorrowRecord = (
  borrow,
  now = new Date(),
  defaultRate = null
) => {
  const borrowData =
    typeof borrow.toObject === "function" ? borrow.toObject() : { ...borrow };

  if (
    borrowData.status === "borrowed" &&
    new Date(borrowData.dueDate) < now &&
    !borrowData.returnDate
  ) {
    borrowData.status = "overdue";
  }

  const fineDetails = computeBorrowFineDetails(borrowData, now, defaultRate);

  return {
    ...borrowData,
    ...fineDetails,
    isOverdue: Boolean(
      fineDetails.overdueDays > 0 &&
        !borrowData.returnDate &&
        borrowData.status !== "issue_requested" &&
        borrowData.status !== "rejected"
    ),
  };
};
