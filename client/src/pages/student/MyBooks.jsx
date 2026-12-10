import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock3,
  RotateCcw,
  AlertTriangle,
  History,
  IndianRupee,
  BadgeCheck,
} from "lucide-react";

import API from "../../services/api";
import Modal from "../../components/common/Modal";
import BookCoverImage from "../../components/books/BookCoverImage";

const tabs = [
  {
    id: "current",
    label: "Current",
    icon: Clock3,
  },
  {
    id: "overdue",
    label: "Overdue",
    icon: AlertTriangle,
  },
  {
    id: "returned",
    label: "Returned",
    icon: History,
  },
  {
    id: "fines",
    label: "Fines",
    icon: IndianRupee,
  },
];

const formatBorrowItem = (borrow) => {
  const isOverdue =
    borrow.status === "overdue" ||
    (borrow.status === "borrowed" &&
      new Date(borrow.dueDate) < new Date() &&
      !borrow.returnDate);

  let status = "current";

  if (borrow.status === "returned") {
    status = "returned";
  } else if (borrow.status === "rejected") {
    status = "rejected";
  } else if (borrow.status === "issue_requested") {
    status = "issue_requested";
  } else if (borrow.status === "return_requested") {
    status = "return_requested";
  } else if (isOverdue) {
    status = "overdue";
  }

  return {
    id: borrow._id,
    title: borrow.book?.title || "Unknown Book",
    category: borrow.book?.category || "General",
    cover: borrow.book?.coverImage?.url || "",
    borrowedDate: formatDate(borrow.borrowDate),
    dueDate: formatDate(borrow.dueDate),
    returnedDate: borrow.returnDate ? formatDate(borrow.returnDate) : null,
    status,
    rejectionReason: borrow.rejectionReason || "",
    returnRejectedAt: borrow.returnRejectedAt || null,
    returnRejectionReason: borrow.returnRejectionReason || "",
    overdueDays: Number(borrow.overdueDays || 0),
    finePerDay: Number(borrow.finePerDay || 10),
    fineAmount: Number(borrow.fineAmount || 0),
    waivedAmount: Number(borrow.waivedAmount || 0),
    finePaidAmount: Number(borrow.finePaidAmount || 0),
    remainingFine: Number(borrow.remainingFine || 0),
    fineStatus: borrow.fineStatus || "none",
    fineWaiveReason: borrow.fineWaiveReason || "",
    finePaymentNote: borrow.finePaymentNote || "",
  };
};

function MyBooks() {
  const [activeTab, setActiveTab] = useState("current");
  const [books, setBooks] = useState([]);
  const [dailyFineRate, setDailyFineRate] = useState(10);
  const [loading, setLoading] = useState(true);
  const [returningId, setReturningId] = useState(null);
  const [error, setError] = useState("");
  const [returnError, setReturnError] = useState("");
  const [returnNotice, setReturnNotice] = useState("");

  const [payModalBook, setPayModalBook] = useState(null);
  const [paymentNote, setPaymentNote] = useState("");
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState("");

  useEffect(() => {
    const fetchMyBooks = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await API.get("/borrows/my");

        const borrows = response.data?.borrows || [];
        if (response.data?.dailyFineRate) {
          setDailyFineRate(Number(response.data.dailyFineRate));
        }

        setBooks(borrows.map(formatBorrowItem));
      } catch (err) {
        console.error("Failed to load my books:", err);

        setError(
          err.response?.data?.message || "Failed to load your books"
        );
      } finally {
        setLoading(false);
      }
    };

    fetchMyBooks();
  }, []);

  const counts = useMemo(
    () => ({
      current: books.filter(
        (book) =>
          book.status === "current" ||
          book.status === "return_requested" ||
          book.status === "issue_requested"
      ).length,
      overdue: books.filter((book) => book.status === "overdue").length,
      returned: books.filter(
        (book) => book.status === "returned" || book.status === "rejected"
      ).length,
      fines: books.filter(
        (book) => book.fineAmount > 0 || book.fineStatus !== "none"
      ).length,
    }),
    [books]
  );

  const totalPendingFines = useMemo(
    () =>
      books.reduce(
        (sum, book) => sum + Number(book.remainingFine || 0),
        0
      ),
    [books]
  );

  const filteredBooks = useMemo(() => {
    if (activeTab === "fines") {
      return books.filter(
        (book) => book.fineAmount > 0 || book.fineStatus !== "none"
      );
    }

    if (activeTab === "current") {
      return books.filter(
        (book) =>
          book.status === "current" ||
          book.status === "return_requested" ||
          book.status === "issue_requested"
      );
    }

    if (activeTab === "returned") {
      return books.filter(
        (book) => book.status === "returned" || book.status === "rejected"
      );
    }

    return books.filter((book) => book.status === activeTab);
  }, [books, activeTab]);

  const handleReturn = async (bookId) => {
    try {
      setReturningId(bookId);
      setReturnError("");
      setReturnNotice("");

      const response = await API.put(`/borrows/${bookId}/return`);

      if (!response.data?.success) {
        throw new Error(
          response.data?.message || "Failed to request book return"
        );
      }

      const updatedBorrow = response.data?.borrow;

      setBooks((currentBooks) =>
        currentBooks.map((book) =>
          book.id === bookId
            ? updatedBorrow
              ? formatBorrowItem(updatedBorrow)
              : {
                  ...book,
                  status: "return_requested",
                }
            : book
        )
      );

      setReturnNotice(
        response.data?.message ||
          "Return request submitted. Waiting for admin confirmation."
      );
      setActiveTab("current");
    } catch (err) {
      console.error("Failed to return book:", err);

      setReturnError(
        err.response?.data?.message ||
          err.message ||
          "Failed to return the book"
      );
    } finally {
      setReturningId(null);
    }
  };

  const openPayModal = (book) => {
    setPayError("");
    setPaymentNote("");
    setPayModalBook(book);
  };

  const closePayModal = () => {
    if (paying) return;
    setPayModalBook(null);
    setPaymentNote("");
    setPayError("");
  };

  const handlePayFine = async (event) => {
    event.preventDefault();
    if (!payModalBook) return;

    try {
      setPaying(true);
      setPayError("");

      const response = await API.put(
        `/borrows/${payModalBook.id}/pay-fine`,
        {
          note: paymentNote.trim(),
        }
      );

      if (!response.data?.success) {
        throw new Error(
          response.data?.message || "Failed to process fine payment"
        );
      }

      const updatedBorrow = response.data?.borrow;

      if (updatedBorrow) {
        setBooks((currentBooks) =>
          currentBooks.map((book) =>
            book.id === payModalBook.id
              ? formatBorrowItem(updatedBorrow)
              : book
          )
        );
      }

      setPayModalBook(null);
      setPaymentNote("");
    } catch (err) {
      console.error("Failed to pay fine:", err);

      setPayError(
        err.response?.data?.message ||
          err.message ||
          "Failed to process fine payment"
      );
    } finally {
      setPaying(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-full bg-[#f7f7f4]">
        <div className="mx-auto flex min-h-[60vh] max-w-7xl items-center justify-center px-5 py-8 sm:px-6 lg:px-8">
          <div className="text-center">
            <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-slate-200 border-t-cyan-700" />

            <p className="mt-3 text-sm text-slate-500">
              Loading your books...
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-full bg-[#f7f7f4]">
        <div className="mx-auto flex min-h-[60vh] max-w-7xl items-center justify-center px-5 py-8 sm:px-6 lg:px-8">
          <div className="w-full max-w-md border border-red-200 bg-white p-6 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center bg-red-50 text-red-600">
              <AlertTriangle size={20} />
            </div>

            <h2 className="mt-4 text-base font-bold text-[#102022]">
              Unable to load your books
            </h2>

            <p className="mt-2 text-sm leading-6 text-slate-500">{error}</p>

            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
            >
              Try Again
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-full bg-[#f7f7f4]">
      <div className="mx-auto max-w-7xl px-5 py-8 sm:px-6 lg:px-8">
        {/* Header */}
        <section className="mb-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-cyan-700">
                <BookOpen size={14} />
                Your Library
              </div>

              <h1 className="text-3xl font-bold tracking-tight text-[#102022] sm:text-4xl">
                My Books
              </h1>

              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
                Keep track of the books you have borrowed, their due dates,
                overdue fines (₹{dailyFineRate}/day), and your borrowing history.
              </p>
            </div>

            <div className="flex items-center gap-2 border border-slate-200 bg-white px-4 py-3">
              <BookOpen size={18} className="text-cyan-700" />

              <div>
                <p className="text-xs text-slate-400">Total activity</p>

                <p className="text-sm font-bold text-[#102022]">
                  {books.length} {books.length === 1 ? "book" : "books"}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Return Error */}
        {returnError && (
          <div className="mb-6 flex items-start gap-3 border border-red-200 bg-red-50 px-4 py-3">
            <AlertTriangle
              size={17}
              className="mt-0.5 shrink-0 text-red-600"
            />

            <div>
              <p className="text-xs font-bold text-red-800">Return failed</p>

              <p className="mt-1 text-xs leading-5 text-red-700">
                {returnError}
              </p>
            </div>
          </div>
        )}

        {/* Return Request Notice */}
        {returnNotice && (
          <div className="mb-6 flex items-start gap-3 border border-cyan-200 bg-cyan-50 px-4 py-3">
            <Clock3 size={17} className="mt-0.5 shrink-0 text-cyan-700" />

            <div>
              <p className="text-xs font-bold text-cyan-900">
                Return Request Submitted
              </p>
              <p className="mt-1 text-xs leading-5 text-cyan-800">
                {returnNotice}
              </p>
            </div>
          </div>
        )}

        {/* Summary */}
        <section className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            icon={Clock3}
            label="Currently Borrowed"
            value={counts.current}
            description="Books with you"
          />

          <SummaryCard
            icon={AlertTriangle}
            label="Overdue"
            value={counts.overdue}
            description="Need your attention"
            warning
          />

          <SummaryCard
            icon={CheckCircle2}
            label="Returned"
            value={counts.returned}
            description="Completed borrows"
          />

          <SummaryCard
            icon={IndianRupee}
            label="Pending Fines"
            value={`₹${totalPendingFines}`}
            description={
              totalPendingFines > 0
                ? `₹${dailyFineRate}/day overdue fee`
                : "No dues pending"
            }
            warning={totalPendingFines > 0}
          />
        </section>

        {/* Tabs */}
        <section className="mb-6 border-b border-slate-200">
          <div className="flex gap-6 overflow-x-auto">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;

              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative flex shrink-0 items-center gap-2 pb-4 text-sm font-semibold transition ${
                    isActive
                      ? "text-[#102022]"
                      : "text-slate-400 hover:text-slate-700"
                  }`}
                >
                  <Icon size={16} />

                  {tab.label}

                  <span
                    className={`min-w-6 px-1.5 py-0.5 text-[11px] font-bold ${
                      isActive
                        ? "bg-[#102022] text-white"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {counts[tab.id]}
                  </span>

                  {isActive && (
                    <span className="absolute bottom-[-1px] left-0 h-0.5 w-full bg-cyan-700" />
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Books */}
        {filteredBooks.length > 0 ? (
          <section className="space-y-4">
            {filteredBooks.map((book) => (
              <BookRow
                key={book.id}
                book={book}
                onReturn={handleReturn}
                onPayFine={openPayModal}
                returningId={returningId}
              />
            ))}
          </section>
        ) : (
          <EmptyState activeTab={activeTab} />
        )}
      </div>

      {/* Pay Fine Modal */}
      <Modal
        isOpen={Boolean(payModalBook)}
        onClose={closePayModal}
        title="Pay Overdue Fine"
        description={
          payModalBook
            ? `Settle the overdue fine for "${payModalBook.title}".`
            : ""
        }
        size="sm"
      >
        {payModalBook && (
          <form onSubmit={handlePayFine} className="space-y-4">
            <div className="border border-slate-200 bg-slate-50 p-4 text-xs">
              <div className="flex items-center justify-between py-1">
                <span className="text-slate-500">Overdue duration</span>
                <span className="font-semibold text-slate-800">
                  {payModalBook.overdueDays}{" "}
                  {payModalBook.overdueDays === 1 ? "day" : "days"} (₹
                  {payModalBook.finePerDay}/day)
                </span>
              </div>

              <div className="flex items-center justify-between py-1">
                <span className="text-slate-500">Total fine</span>
                <span className="font-semibold text-slate-800">
                  ₹{payModalBook.fineAmount}
                </span>
              </div>

              {payModalBook.waivedAmount > 0 && (
                <div className="flex items-center justify-between py-1 text-emerald-700">
                  <span>Fee waived by admin</span>
                  <span className="font-semibold">
                    -₹{payModalBook.waivedAmount}
                  </span>
                </div>
              )}

              <div className="mt-2 flex items-center justify-between border-t border-slate-200 pt-2 text-sm font-bold text-[#102022]">
                <span>Payable amount</span>
                <span>₹{payModalBook.remainingFine}</span>
              </div>
            </div>

            <div>
              <label
                htmlFor="paymentNote"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Payment reference / note (optional)
              </label>

              <input
                id="paymentNote"
                type="text"
                value={paymentNote}
                onChange={(e) => setPaymentNote(e.target.value)}
                placeholder="e.g. UPI Ref / Library Desk Receipt"
                maxLength={500}
                className="h-10 w-full border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-cyan-700"
              />
            </div>

            {payError && (
              <div className="border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {payError}
              </div>
            )}

            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={closePayModal}
                disabled={paying}
                className="border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={paying}
                className="inline-flex items-center justify-center gap-2 bg-[#102022] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-cyan-800 disabled:opacity-60"
              >
                <IndianRupee size={14} />
                {paying
                  ? "Processing..."
                  : `Pay ₹${payModalBook.remainingFine}`}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

function formatDate(date) {
  if (!date) {
    return "—";
  }

  return new Date(date).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function SummaryCard({
  icon: Icon,
  label,
  value,
  description,
  warning = false,
}) {
  const showWarning =
    warning && (typeof value === "number" ? value > 0 : value !== "₹0");

  return (
    <div
      className={`border bg-white p-5 ${
        showWarning ? "border-amber-200" : "border-slate-200"
      }`}
    >
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            {label}
          </p>

          <p className="mt-2 text-3xl font-bold tracking-tight text-[#102022]">
            {value}
          </p>

          <p className="mt-1 text-xs text-slate-400">{description}</p>
        </div>

        <div
          className={`flex h-10 w-10 items-center justify-center ${
            showWarning
              ? "bg-amber-50 text-amber-600"
              : "bg-cyan-50 text-cyan-700"
          }`}
        >
          <Icon size={19} />
        </div>
      </div>
    </div>
  );
}

function BookRow({ book, onReturn, onPayFine, returningId }) {
  const isReturned = book.status === "returned";
  const isRejected = book.status === "rejected";
  const isIssueRequested = book.status === "issue_requested";
  const isReturnRequested = book.status === "return_requested";
  const isOverdue = book.status === "overdue";
  const isReturning = returningId === book.id;
  const hasFine = book.fineAmount > 0;

  return (
    <article
      className={`border bg-white p-4 sm:p-5 ${
        isOverdue || (isReturned && book.remainingFine > 0)
          ? "border-amber-200"
          : "border-slate-200"
      }`}
    >
      <div className="flex flex-col gap-5 sm:flex-row">
        {/* Cover */}
        <div className="h-40 w-28 shrink-0 overflow-hidden bg-slate-100">
          <BookCoverImage
            src={book.cover}
            title={book.title}
            category={book.category}
          />
        </div>

        {/* Main info */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <span className="inline-flex bg-slate-100 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {book.category}
              </span>

              <h2 className="mt-2 text-xl font-bold text-[#102022]">
                {book.title}
              </h2>

              <p className="mt-1 text-sm text-slate-500">Library Collection</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={book.status} />
              {book.returnRejectedAt &&
                !isReturned &&
                !isReturnRequested && (
                  <span className="inline-flex w-fit items-center gap-1 border border-red-200 bg-red-50 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wide text-red-700">
                    <AlertTriangle size={12} />
                    Return Rejected
                  </span>
                )}
              {hasFine && <FineBadge fineStatus={book.fineStatus} />}
            </div>
          </div>

          {/* Dates */}
          <div className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-3">
            <DateInfo
              icon={CalendarDays}
              label="Borrowed"
              value={book.borrowedDate}
            />

            <DateInfo
              icon={CalendarDays}
              label={isReturned ? "Due date" : "Due"}
              value={book.dueDate}
              warning={isOverdue}
            />

            {isReturned && (
              <DateInfo
                icon={CheckCircle2}
                label="Returned"
                value={book.returnedDate}
              />
            )}
          </div>

          {/* Overdue warning */}
          {isOverdue && (
            <div className="mt-4 flex items-start gap-3 border border-amber-200 bg-amber-50 px-4 py-3">
              <AlertTriangle
                size={17}
                className="mt-0.5 shrink-0 text-amber-600"
              />

              <div>
                <p className="text-xs font-bold text-amber-800">
                  Overdue by {book.overdueDays}{" "}
                  {book.overdueDays === 1 ? "day" : "days"} — Accruing fine: ₹
                  {book.remainingFine}
                </p>

                <p className="mt-1 text-xs leading-5 text-amber-700">
                  A daily fine of ₹{book.finePerDay}/day applies. Please return
                  this book to stop daily charges and settle the fine.
                </p>
              </div>
            </div>
          )}

          {/* Fine breakdown for returned overdue books */}
          {isReturned && hasFine && (
            <div className="mt-4 border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1 text-xs">
                  <p className="font-bold text-[#102022]">
                    Overdue Fine: ₹{book.fineAmount}{" "}
                    <span className="font-normal text-slate-500">
                      ({book.overdueDays}{" "}
                      {book.overdueDays === 1 ? "day" : "days"} × ₹
                      {book.finePerDay}/day)
                    </span>
                  </p>

                  {book.waivedAmount > 0 && (
                    <p className="text-emerald-700">
                      Waived: ₹{book.waivedAmount}
                      {book.fineWaiveReason
                        ? ` — "${book.fineWaiveReason}"`
                        : ""}
                    </p>
                  )}

                  {book.finePaidAmount > 0 && (
                    <p className="text-slate-600">
                      Paid: ₹{book.finePaidAmount}
                      {book.finePaymentNote
                        ? ` (${book.finePaymentNote})`
                        : ""}
                    </p>
                  )}

                  {book.remainingFine > 0 && (
                    <p className="font-semibold text-amber-700">
                      Remaining payable: ₹{book.remainingFine}
                    </p>
                  )}
                </div>

                {book.remainingFine > 0 && (
                  <button
                    type="button"
                    onClick={() => onPayFine(book)}
                    className="inline-flex shrink-0 items-center gap-1.5 bg-[#102022] px-4 py-2 text-xs font-bold text-white transition hover:bg-cyan-800"
                  >
                    <IndianRupee size={13} />
                    Pay Fine (₹{book.remainingFine})
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Issue requested info */}
          {isIssueRequested && (
            <div className="mt-4 flex items-start gap-3 border border-amber-200 bg-amber-50 px-4 py-3">
              <Clock3 size={17} className="mt-0.5 shrink-0 text-amber-700" />
              <div>
                <p className="text-xs font-bold text-amber-900">
                  Issue request pending admin approval
                </p>
                <p className="mt-1 text-xs leading-5 text-amber-800">
                  Your request has been sent to the library administrator. The
                  book will be issued once approved.
                </p>
              </div>
            </div>
          )}

          {/* Rejected info */}
          {isRejected && (
            <div className="mt-4 flex items-start gap-3 border border-red-200 bg-red-50 px-4 py-3">
              <AlertTriangle
                size={17}
                className="mt-0.5 shrink-0 text-red-600"
              />
              <div>
                <p className="text-xs font-bold text-red-800">
                  Issue request rejected
                </p>
                <p className="mt-1 text-xs leading-5 text-red-700">
                  {book.rejectionReason
                    ? `Reason: ${book.rejectionReason}`
                    : "The library administrator did not approve this borrow request."}
                </p>
              </div>
            </div>
          )}

          {/* Previous return rejected notice */}
          {book.returnRejectedAt &&
            !isReturned &&
            !isReturnRequested && (
              <div className="mt-4 flex items-start gap-3 border border-red-200 bg-red-50 px-4 py-3">
                <AlertTriangle
                  size={17}
                  className="mt-0.5 shrink-0 text-red-600"
                />
                <div>
                  <p className="text-xs font-bold text-red-800">
                    Return request rejected
                  </p>
                  <p className="mt-1 text-xs leading-5 text-red-700">
                    {book.returnRejectionReason
                      ? `Reason: ${book.returnRejectionReason}`
                      : "The admin rejected your return request because the book was not handed over. Please hand over the book and request return again."}
                  </p>
                </div>
              </div>
            )}

          {/* Return requested info */}
          {isReturnRequested && (
            <div className="mt-4 flex items-start gap-3 border border-cyan-200 bg-cyan-50 px-4 py-3">
              <Clock3 size={17} className="mt-0.5 shrink-0 text-cyan-700" />
              <div>
                <p className="text-xs font-bold text-cyan-900">
                  Return requested — awaiting admin confirmation
                </p>
                <p className="mt-1 text-xs leading-5 text-cyan-800">
                  Your book will move to Returned once the library administrator
                  confirms receipt.
                </p>
              </div>
            </div>
          )}

          {/* Action */}
          {!isReturned && !isRejected && !isIssueRequested && (
            <div className="mt-5 flex justify-end">
              {isReturnRequested ? (
                <button
                  type="button"
                  disabled
                  className="inline-flex cursor-not-allowed items-center gap-2 border border-cyan-200 bg-cyan-50 px-4 py-2.5 text-xs font-bold text-cyan-800 opacity-85"
                >
                  <Clock3 size={15} />
                  Awaiting Admin Confirmation
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onReturn(book.id)}
                  disabled={isReturning}
                  className="inline-flex items-center gap-2 bg-[#102022] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-cyan-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <RotateCcw
                    size={15}
                    className={isReturning ? "animate-spin" : ""}
                  />

                  {isReturning ? "Submitting..." : "Request Return"}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

function DateInfo({ icon: Icon, label, value, warning = false }) {
  return (
    <div className="flex items-center gap-3">
      <div
        className={`flex h-9 w-9 shrink-0 items-center justify-center ${
          warning
            ? "bg-amber-50 text-amber-600"
            : "bg-slate-50 text-slate-500"
        }`}
      >
        <Icon size={16} />
      </div>

      <div>
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
          {label}
        </p>

        <p
          className={`mt-0.5 text-sm font-semibold ${
            warning ? "text-amber-700" : "text-slate-700"
          }`}
        >
          {value}
        </p>
      </div>
    </div>
  );
}

function StatusBadge({ status }) {
  const config = {
    current: {
      label: "Currently Borrowed",
      className: "bg-cyan-50 text-cyan-700",
      icon: Clock3,
    },

    issue_requested: {
      label: "Issue Pending",
      className: "border border-amber-200 bg-amber-50 text-amber-800",
      icon: Clock3,
    },

    rejected: {
      label: "Rejected",
      className: "border border-red-200 bg-red-50 text-red-700",
      icon: AlertTriangle,
    },

    return_requested: {
      label: "Return Pending",
      className: "border border-cyan-200 bg-cyan-50 text-cyan-800",
      icon: Clock3,
    },

    overdue: {
      label: "Overdue",
      className: "bg-amber-50 text-amber-700",
      icon: AlertTriangle,
    },

    returned: {
      label: "Returned",
      className: "bg-emerald-50 text-emerald-700",
      icon: CheckCircle2,
    },
  };

  const item = config[status] || config.current;
  const Icon = item.icon;

  return (
    <span
      className={`inline-flex w-fit items-center gap-1.5 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wide ${item.className}`}
    >
      <Icon size={13} />
      {item.label}
    </span>
  );
}

function FineBadge({ fineStatus }) {
  const config = {
    pending: {
      label: "Fine Pending",
      className: "border border-amber-200 bg-amber-50 text-amber-800",
      icon: IndianRupee,
    },
    paid: {
      label: "Fine Paid",
      className: "border border-emerald-200 bg-emerald-50 text-emerald-800",
      icon: BadgeCheck,
    },
    waived: {
      label: "Fee Waived",
      className: "border border-cyan-200 bg-cyan-50 text-cyan-800",
      icon: BadgeCheck,
    },
  };

  const item = config[fineStatus];
  if (!item) return null;

  const Icon = item.icon;

  return (
    <span
      className={`inline-flex w-fit items-center gap-1 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wide ${item.className}`}
    >
      <Icon size={12} />
      {item.label}
    </span>
  );
}

function EmptyState({ activeTab }) {
  const messages = {
    current: {
      title: "No books currently borrowed",
      description:
        "Books you borrow will appear here along with their due dates.",
    },

    overdue: {
      title: "No overdue books",
      description:
        "Great! You have no overdue books that need your attention.",
    },

    returned: {
      title: "No returned books yet",
      description: "Your completed borrowing history will appear here.",
    },

    fines: {
      title: "No fine records",
      description:
        "You have no overdue fines, payments, or fee waivers on your account.",
    },
  };

  const message = messages[activeTab] || messages.current;

  return (
    <div className="border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center bg-slate-50 text-slate-400">
        <BookOpen size={21} />
      </div>

      <h2 className="mt-4 text-base font-bold text-[#102022]">
        {message.title}
      </h2>

      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-400">
        {message.description}
      </p>
    </div>
  );
}

export default MyBooks;
