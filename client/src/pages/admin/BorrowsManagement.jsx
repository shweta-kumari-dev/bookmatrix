import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BadgeCheck,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock3,
  IndianRupee,
  Pencil,
  RotateCcw,
  Search,
  Users,
  X,
} from "lucide-react";

import API from "../../services/api";
import Modal from "../../components/common/Modal";
import BookCoverImage from "../../components/books/BookCoverImage";

const statusOptions = [
  { value: "ALL", label: "All records" },
  { value: "ISSUE_REQUESTED", label: "Issue requested" },
  { value: "RETURN_REQUESTED", label: "Return requested" },
  { value: "BORROWED", label: "Active" },
  { value: "OVERDUE", label: "Overdue" },
  { value: "RETURNED", label: "Returned" },
  { value: "REJECTED", label: "Rejected" },
];

const fineFilterOptions = [
  { value: "ALL", label: "All fines" },
  { value: "PENDING", label: "Pending fine" },
  { value: "PAID", label: "Fine paid" },
  { value: "WAIVED", label: "Fee waived" },
];

const formatDate = (date) => {
  if (!date) {
    return "—";
  }

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return "—";
  }

  return parsedDate.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const normalizeStatus = (status) => {
  const value = String(status || "").toLowerCase();

  if (value === "returned") {
    return "RETURNED";
  }

  if (value === "rejected") {
    return "REJECTED";
  }

  if (value === "issue_requested") {
    return "ISSUE_REQUESTED";
  }

  if (value === "return_requested") {
    return "RETURN_REQUESTED";
  }

  if (value === "overdue") {
    return "OVERDUE";
  }

  return "BORROWED";
};

const getStatusLabel = (status) => {
  switch (status) {
    case "ISSUE_REQUESTED":
      return "Issue Requested";
    case "BORROWED":
      return "Active";
    case "RETURN_REQUESTED":
      return "Return Requested";
    case "OVERDUE":
      return "Overdue";
    case "RETURNED":
      return "Returned";
    case "REJECTED":
      return "Rejected";
    default:
      return status;
  }
};

const getStatusClasses = (status) => {
  switch (status) {
    case "ISSUE_REQUESTED":
      return "border-amber-200 bg-amber-50 text-amber-800";
    case "BORROWED":
      return "border-cyan-200 bg-cyan-50 text-cyan-700";
    case "RETURN_REQUESTED":
      return "border-amber-200 bg-amber-50 text-amber-800";
    case "OVERDUE":
      return "border-red-200 bg-red-50 text-red-700";
    case "RETURNED":
      return "border-emerald-200 bg-emerald-50 text-emerald-700";
    case "REJECTED":
      return "border-slate-200 bg-slate-100 text-slate-600";
    default:
      return "border-slate-200 bg-slate-50 text-slate-600";
  }
};

const getInitials = (name) => {
  if (!name) {
    return "ST";
  }

  return name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
};

const normalizeBorrow = (borrow) => {
  return {
    id: borrow._id,

    student: {
      name: borrow.user?.name || "Unknown Student",
      email: borrow.user?.email || "No email available",
      initials: getInitials(borrow.user?.name),
    },

    book: {
      title: borrow.book?.title || "Unknown Book",
      category: borrow.book?.category || "Library",
      cover: borrow.book?.coverImage?.url || "",
    },

    borrowDate: borrow.borrowDate,
    dueDate: borrow.dueDate,
    returnDate: borrow.returnDate,
    status: normalizeStatus(borrow.status),

    overdueDays: Number(borrow.overdueDays || 0),
    finePerDay: Number(borrow.finePerDay || 10),
    fineAmount: Number(borrow.fineAmount || 0),
    waivedAmount: Number(borrow.waivedAmount || 0),
    finePaidAmount: Number(borrow.finePaidAmount || 0),
    remainingFine: Number(borrow.remainingFine || 0),
    fineStatus: borrow.fineStatus || "none",
    fineWaiveReason: borrow.fineWaiveReason || "",
    finePaymentNote: borrow.finePaymentNote || "",
    waivedByName: borrow.fineWaivedBy?.name || "",
    returnRejectedAt: borrow.returnRejectedAt || null,
    returnRejectionReason: borrow.returnRejectionReason || "",
  };
};

function StatusBadge({ status }) {
  const Icon =
    status === "OVERDUE"
      ? AlertTriangle
      : status === "RETURNED"
      ? CheckCircle2
      : Clock3;

  return (
    <span
      className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.08em] ${getStatusClasses(
        status
      )}`}
    >
      <Icon size={12} />
      {getStatusLabel(status)}
    </span>
  );
}

function FineStatusBadge({ fineStatus }) {
  const styles = {
    pending: "border-amber-200 bg-amber-50 text-amber-800",
    paid: "border-emerald-200 bg-emerald-50 text-emerald-700",
    waived: "border-cyan-200 bg-cyan-50 text-cyan-800",
  };

  const labels = {
    pending: "Pending",
    paid: "Paid",
    waived: "Waived",
  };

  if (!styles[fineStatus]) {
    return null;
  }

  return (
    <span
      className={`inline-flex items-center gap-1 border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ${styles[fineStatus]}`}
    >
      {fineStatus === "pending" ? (
        <IndianRupee size={10} />
      ) : (
        <BadgeCheck size={10} />
      )}
      {labels[fineStatus]}
    </span>
  );
}

function StatCard({ icon: Icon, label, value, description }) {
  return (
    <div className="border border-slate-200 bg-white p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
            {label}
          </p>

          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            {value}
          </p>

          <p className="mt-1 text-xs text-slate-500">{description}</p>
        </div>

        <div className="flex h-10 w-10 shrink-0 items-center justify-center border border-slate-200 bg-slate-50 text-cyan-700">
          <Icon size={19} />
        </div>
      </div>
    </div>
  );
}

function ReturnModal({ borrow, onClose, onConfirm, loading }) {
  if (!borrow) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/45 px-4 py-6">
      <div className="w-full max-w-md border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-cyan-700">
              Return book
            </p>

            <h3 className="mt-1 text-lg font-semibold text-slate-900">
              Confirm return
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="flex h-8 w-8 items-center justify-center text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="px-5 py-5">
          <div className="flex gap-4 border border-slate-200 bg-slate-50 p-4">
            <div className="h-20 w-14 shrink-0 overflow-hidden bg-slate-200">
              <BookCoverImage
                src={borrow.book.cover}
                title={borrow.book.title}
                compact
              />
            </div>

            <div className="min-w-0">
              <p className="font-semibold text-slate-900">
                {borrow.book.title}
              </p>

              <p className="mt-1 text-xs text-slate-500">
                {borrow.book.category}
              </p>

              <p className="mt-2 text-xs text-slate-600">
                Borrowed by{" "}
                <span className="font-semibold text-slate-800">
                  {borrow.student.name}
                </span>
              </p>
            </div>
          </div>

          {borrow.remainingFine > 0 && (
            <div className="mt-4 border-l-2 border-red-400 bg-red-50 px-4 py-3">
              <p className="text-xs font-semibold text-red-800">
                Overdue fine applies: ₹{borrow.remainingFine} ({borrow.overdueDays}{" "}
                {borrow.overdueDays === 1 ? "day" : "days"} × ₹{borrow.finePerDay}/day)
              </p>
              <p className="mt-1 text-xs text-red-700/80">
                Returning stops daily charges. You can collect payment or waive the fee afterward.
              </p>
            </div>
          )}

          <div className="mt-4 border-l-2 border-amber-400 bg-amber-50 px-4 py-3">
            <p className="text-xs leading-5 text-amber-800">
              Marking this book as returned will close the active borrow record.
              The borrowing history will remain available.
            </p>
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-slate-200 px-5 py-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 bg-[#102022] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-cyan-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? (
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
            ) : (
              <RotateCcw size={14} />
            )}

            {loading ? "Returning..." : "Confirm return"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function BorrowsManagement() {
  const [borrows, setBorrows] = useState([]);
  const [dailyFineRate, setDailyFineRate] = useState(10);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [fineFilter, setFineFilter] = useState("ALL");

  const [selectedBorrow, setSelectedBorrow] = useState(null);
  const [showStatusMenu, setShowStatusMenu] = useState(false);
  const [showFineMenu, setShowFineMenu] = useState(false);

  const [loading, setLoading] = useState(true);
  const [returning, setReturning] = useState(false);

  const [error, setError] = useState("");
  const [returnError, setReturnError] = useState("");

  // Pay fine modal state
  const [payModalBorrow, setPayModalBorrow] = useState(null);
  const [paymentNote, setPaymentNote] = useState("");
  const [payingFine, setPayingFine] = useState(false);
  const [payError, setPayError] = useState("");

  // Waive fine modal state
  const [waiveModalBorrow, setWaiveModalBorrow] = useState(null);
  const [waiveType, setWaiveType] = useState("full");
  const [waiveAmount, setWaiveAmount] = useState("");
  const [waiveReason, setWaiveReason] = useState("");
  const [waivingFine, setWaivingFine] = useState(false);
  const [waiveError, setWaiveError] = useState("");

  // Inline daily fine rate editor state
  const [editingRate, setEditingRate] = useState(false);
  const [rateInput, setRateInput] = useState("");
  const [savingRate, setSavingRate] = useState(false);
  const [rateFeedback, setRateFeedback] = useState("");

  // Issue approve/reject state
  const [approvingId, setApprovingId] = useState(null);
  const [rejectModalBorrow, setRejectModalBorrow] = useState(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [rejectError, setRejectError] = useState("");

  // Return reject state
  const [rejectReturnModalBorrow, setRejectReturnModalBorrow] = useState(null);
  const [rejectReturnReason, setRejectReturnReason] = useState("");
  const [rejectingReturn, setRejectingReturn] = useState(false);
  const [rejectReturnError, setRejectReturnError] = useState("");

  useEffect(() => {
    const fetchBorrows = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await API.get("/borrows");

        if (!response.data?.success) {
          throw new Error(
            response.data?.message || "Failed to fetch borrow records"
          );
        }

        const records = response.data?.borrows || [];
        if (response.data?.dailyFineRate) {
          setDailyFineRate(Number(response.data.dailyFineRate));
        }

        setBorrows(records.map(normalizeBorrow));
      } catch (err) {
        console.error("Failed to fetch borrow records:", err);

        setError(
          err.response?.data?.message ||
            err.message ||
            "Failed to load borrow records"
        );
      } finally {
        setLoading(false);
      }
    };

    fetchBorrows();
  }, []);

  const filteredBorrows = useMemo(() => {
    const query = search.trim().toLowerCase();

    return borrows.filter((borrow) => {
      const matchesSearch =
        !query ||
        borrow.student.name.toLowerCase().includes(query) ||
        borrow.student.email.toLowerCase().includes(query) ||
        borrow.book.title.toLowerCase().includes(query) ||
        borrow.id.toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === "ALL" || borrow.status === statusFilter;

      const matchesFine =
        fineFilter === "ALL" ||
        (fineFilter === "PENDING" && borrow.fineStatus === "pending") ||
        (fineFilter === "PAID" && borrow.fineStatus === "paid") ||
        (fineFilter === "WAIVED" && borrow.fineStatus === "waived");

      return matchesSearch && matchesStatus && matchesFine;
    });
  }, [borrows, search, statusFilter, fineFilter]);

  const stats = useMemo(() => {
    return {
      total: borrows.length,
      issueRequested: borrows.filter(
        (item) => item.status === "ISSUE_REQUESTED"
      ).length,
      active: borrows.filter((item) => item.status === "BORROWED").length,
      returnRequested: borrows.filter(
        (item) => item.status === "RETURN_REQUESTED"
      ).length,
      overdue: borrows.filter((item) => item.status === "OVERDUE").length,
      returned: borrows.filter((item) => item.status === "RETURNED").length,
      pendingFines: borrows.reduce(
        (sum, item) => sum + Number(item.remainingFine || 0),
        0
      ),
      collectedFines: borrows.reduce(
        (sum, item) => sum + Number(item.finePaidAmount || 0),
        0
      ),
      waivedFines: borrows.reduce(
        (sum, item) => sum + Number(item.waivedAmount || 0),
        0
      ),
    };
  }, [borrows]);

  const selectedStatusLabel =
    statusOptions.find((option) => option.value === statusFilter)?.label ||
    "All records";

  const selectedFineLabel =
    fineFilterOptions.find((option) => option.value === fineFilter)?.label ||
    "All fines";

  const handleReturn = async () => {
    if (!selectedBorrow) {
      return;
    }

    try {
      setReturning(true);
      setReturnError("");

      const response = await API.put(`/borrows/${selectedBorrow.id}/return`);

      if (!response.data?.success) {
        throw new Error(response.data?.message || "Failed to return book");
      }

      const returnedBorrow = response.data?.borrow;

      setBorrows((current) =>
        current.map((borrow) =>
          borrow.id === selectedBorrow.id
            ? returnedBorrow
              ? normalizeBorrow(returnedBorrow)
              : {
                  ...borrow,
                  status: "RETURNED",
                  returnDate: new Date().toISOString(),
                }
            : borrow
        )
      );

      setSelectedBorrow(null);
    } catch (err) {
      console.error("Failed to return book:", err);

      setReturnError(
        err.response?.data?.message || err.message || "Failed to return book"
      );
    } finally {
      setReturning(false);
    }
  };

  const openPayModal = (borrow) => {
    setPayError("");
    setPaymentNote("");
    setPayModalBorrow(borrow);
  };

  const handlePayFine = async (event) => {
    event.preventDefault();
    if (!payModalBorrow) return;

    try {
      setPayingFine(true);
      setPayError("");

      const response = await API.put(
        `/borrows/${payModalBorrow.id}/pay-fine`,
        { note: paymentNote.trim() }
      );

      if (!response.data?.success) {
        throw new Error(
          response.data?.message || "Failed to mark fine as paid"
        );
      }

      const updatedBorrow = response.data?.borrow;
      if (updatedBorrow) {
        setBorrows((current) =>
          current.map((item) =>
            item.id === payModalBorrow.id
              ? normalizeBorrow(updatedBorrow)
              : item
          )
        );
      }

      setPayModalBorrow(null);
      setPaymentNote("");
    } catch (err) {
      setPayError(
        err.response?.data?.message ||
          err.message ||
          "Failed to mark fine as paid"
      );
    } finally {
      setPayingFine(false);
    }
  };

  const openWaiveModal = (borrow) => {
    setWaiveError("");
    setWaiveType("full");
    setWaiveAmount(String(borrow.remainingFine));
    setWaiveReason("");
    setWaiveModalBorrow(borrow);
  };

  const handleWaiveFine = async (event) => {
    event.preventDefault();
    if (!waiveModalBorrow) return;

    if (waiveType === "partial") {
      const parsed = Number(waiveAmount);
      if (
        !Number.isFinite(parsed) ||
        parsed <= 0 ||
        parsed > waiveModalBorrow.remainingFine
      ) {
        setWaiveError(
          `Enter an amount between 1 and ${waiveModalBorrow.remainingFine}.`
        );
        return;
      }
    }

    try {
      setWaivingFine(true);
      setWaiveError("");

      const response = await API.put(
        `/borrows/${waiveModalBorrow.id}/waive-fine`,
        {
          waiveType,
          amount: waiveType === "partial" ? Number(waiveAmount) : undefined,
          reason: waiveReason.trim(),
        }
      );

      if (!response.data?.success) {
        throw new Error(response.data?.message || "Failed to waive fine");
      }

      const updatedBorrow = response.data?.borrow;
      if (updatedBorrow) {
        setBorrows((current) =>
          current.map((item) =>
            item.id === waiveModalBorrow.id
              ? normalizeBorrow(updatedBorrow)
              : item
          )
        );
      }

      setWaiveModalBorrow(null);
      setWaiveReason("");
    } catch (err) {
      setWaiveError(
        err.response?.data?.message || err.message || "Failed to waive fine"
      );
    } finally {
      setWaivingFine(false);
    }
  };

  const handleSaveFineRate = async (event) => {
    event.preventDefault();
    const parsed = Number(rateInput);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 10000) {
      setRateFeedback("Enter a valid rate between ₹1 and ₹10,000.");
      return;
    }

    try {
      setSavingRate(true);
      setRateFeedback("");
      const response = await API.put("/admin/settings/fine-rate", {
        dailyFineRate: parsed,
      });

      if (!response.data?.success) {
        throw new Error(response.data?.message || "Failed to update rate");
      }

      setDailyFineRate(Number(response.data.dailyFineRate));
      setEditingRate(false);

      // Refresh borrows so active overdue fines reflect the new rate if applicable
      const refreshed = await API.get("/borrows");
      if (refreshed.data?.borrows) {
        setBorrows(refreshed.data.borrows.map(normalizeBorrow));
      }
    } catch (err) {
      setRateFeedback(
        err.response?.data?.message || err.message || "Failed to update rate"
      );
    } finally {
      setSavingRate(false);
    }
  };

  const handleApproveIssue = async (borrow) => {
    try {
      setApprovingId(borrow.id);
      setReturnError("");

      const response = await API.put(`/borrows/${borrow.id}/approve-issue`);

      if (!response.data?.success) {
        throw new Error(
          response.data?.message || "Failed to approve issue request"
        );
      }

      const updatedBorrow = response.data?.borrow;
      if (updatedBorrow) {
        setBorrows((current) =>
          current.map((item) =>
            item.id === borrow.id ? normalizeBorrow(updatedBorrow) : item
          )
        );
      }
    } catch (err) {
      setReturnError(
        err.response?.data?.message ||
          err.message ||
          "Failed to approve issue request"
      );
    } finally {
      setApprovingId(null);
    }
  };

  const openRejectModal = (borrow) => {
    setRejectError("");
    setRejectReason("");
    setRejectModalBorrow(borrow);
  };

  const handleRejectIssue = async (event) => {
    event.preventDefault();
    if (!rejectModalBorrow) return;

    try {
      setRejecting(true);
      setRejectError("");

      const response = await API.put(
        `/borrows/${rejectModalBorrow.id}/reject-issue`,
        { reason: rejectReason.trim() }
      );

      if (!response.data?.success) {
        throw new Error(
          response.data?.message || "Failed to reject issue request"
        );
      }

      const updatedBorrow = response.data?.borrow;
      if (updatedBorrow) {
        setBorrows((current) =>
          current.map((item) =>
            item.id === rejectModalBorrow.id
              ? normalizeBorrow(updatedBorrow)
              : item
          )
        );
      }

      setRejectModalBorrow(null);
      setRejectReason("");
    } catch (err) {
      setRejectError(
        err.response?.data?.message ||
          err.message ||
          "Failed to reject issue request"
      );
    } finally {
      setRejecting(false);
    }
  };

  const openRejectReturnModal = (borrow) => {
    setRejectReturnError("");
    setRejectReturnReason("");
    setRejectReturnModalBorrow(borrow);
  };

  const handleRejectReturn = async (event) => {
    event.preventDefault();
    if (!rejectReturnModalBorrow) return;

    try {
      setRejectingReturn(true);
      setRejectReturnError("");

      const response = await API.put(
        `/borrows/${rejectReturnModalBorrow.id}/reject-return`,
        { reason: rejectReturnReason.trim() }
      );

      if (!response.data?.success) {
        throw new Error(
          response.data?.message || "Failed to reject return request"
        );
      }

      const updatedBorrow = response.data?.borrow;
      if (updatedBorrow) {
        setBorrows((current) =>
          current.map((item) =>
            item.id === rejectReturnModalBorrow.id
              ? normalizeBorrow(updatedBorrow)
              : item
          )
        );
      }

      setRejectReturnModalBorrow(null);
      setRejectReturnReason("");
    } catch (err) {
      setRejectReturnError(
        err.response?.data?.message ||
          err.message ||
          "Failed to reject return request"
      );
    } finally {
      setRejectingReturn(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <div className="text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-slate-200 border-t-cyan-700" />

          <p className="mt-3 text-sm text-slate-500">
            Loading borrow records...
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <div className="w-full max-w-md border border-red-200 bg-white p-6 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center bg-red-50 text-red-600">
            <AlertTriangle size={20} />
          </div>

          <h2 className="mt-4 text-base font-bold text-[#102022]">
            Unable to load borrow records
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
    );
  }

  return (
    <>
      <div className="space-y-6">
        {/* PAGE INTRO */}
        <section className="border border-slate-200 bg-white px-5 py-6 sm:px-7">
          <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
            <div>
              <div className="flex items-center gap-2 text-cyan-700">
                <BookOpen size={16} />

                <span className="text-[10px] font-bold uppercase tracking-[0.2em]">
                  Circulation & Fines
                </span>
              </div>

              <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
                Borrow management
              </h1>

              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
                Monitor active loans, overdue books (₹{dailyFineRate}/day fine),
                collect fine payments, and apply fee waivers.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!editingRate ? (
                <button
                  type="button"
                  onClick={() => {
                    setRateInput(String(dailyFineRate));
                    setRateFeedback("");
                    setEditingRate(true);
                  }}
                  className="inline-flex items-center gap-1.5 border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-cyan-300 hover:bg-cyan-50 hover:text-cyan-800"
                >
                  <Pencil size={13} />
                  Fine Rate: ₹{dailyFineRate}/day
                </button>
              ) : (
                <form
                  onSubmit={handleSaveFineRate}
                  className="flex flex-wrap items-center gap-1.5"
                >
                  <div className="flex items-center border border-slate-300 bg-white">
                    <span className="px-2 text-xs font-semibold text-slate-500">
                      ₹
                    </span>
                    <input
                      type="number"
                      min="1"
                      max="10000"
                      step="1"
                      value={rateInput}
                      onChange={(e) => setRateInput(e.target.value)}
                      className="h-8 w-20 pr-2 text-xs font-semibold text-slate-800 outline-none"
                      aria-label="Daily fine rate"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingRate}
                    className="inline-flex h-8 items-center gap-1 bg-[#102022] px-2.5 text-xs font-semibold text-white hover:bg-cyan-800 disabled:opacity-60"
                  >
                    <Check size={12} />
                    {savingRate ? "..." : "Save"}
                  </button>
                  <button
                    type="button"
                    disabled={savingRate}
                    onClick={() => {
                      setEditingRate(false);
                      setRateFeedback("");
                    }}
                    className="inline-flex h-8 items-center border border-slate-200 px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                </form>
              )}

              <div className="flex items-center gap-2 border border-slate-200 bg-slate-50 px-3 py-2">
                <Users size={16} className="text-cyan-700" />

                <span className="text-xs font-medium text-slate-600">
                  {stats.total} total records
                </span>
              </div>
            </div>
          </div>
          {rateFeedback && (
            <div className="mt-3 border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {rateFeedback}
            </div>
          )}
        </section>

        {/* RETURN ERROR */}
        {returnError && (
          <div className="flex items-start gap-3 border border-red-200 bg-red-50 px-4 py-3">
            <AlertTriangle
              size={17}
              className="mt-0.5 shrink-0 text-red-600"
            />

            <div className="min-w-0">
              <p className="text-xs font-bold text-red-800">Return failed</p>

              <p className="mt-1 text-xs leading-5 text-red-700">
                {returnError}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setReturnError("")}
              className="ml-auto text-xs font-semibold text-red-500 hover:text-red-700"
            >
              ×
            </button>
          </div>
        )}

        {/* STATS */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            icon={BookOpen}
            label="All records"
            value={stats.total}
            description="Total borrowing history"
          />

          <StatCard
            icon={Clock3}
            label="Active"
            value={stats.active}
            description="Currently borrowed books"
          />

          <StatCard
            icon={AlertTriangle}
            label="Overdue"
            value={stats.overdue}
            description="Requires attention"
          />

          <StatCard
            icon={IndianRupee}
            label="Pending fines"
            value={`₹${stats.pendingFines}`}
            description={`Collected: ₹${stats.collectedFines} • Waived: ₹${stats.waivedFines}`}
          />
        </section>

        {/* FILTER BAR */}
        <section className="border border-slate-200 bg-white p-4">
          <div className="flex flex-col gap-3 lg:flex-row">
            {/* SEARCH */}
            <div className="relative flex-1">
              <Search
                size={17}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />

              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search student, book or borrow ID..."
                className="h-11 w-full border border-slate-200 bg-slate-50 pl-10 pr-4 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-cyan-600 focus:bg-white"
              />
            </div>

            {/* STATUS FILTER */}
            <div className="relative lg:w-48">
              <button
                type="button"
                onClick={() => {
                  setShowStatusMenu((current) => !current);
                  setShowFineMenu(false);
                }}
                className="flex h-11 w-full items-center justify-between border border-slate-200 bg-white px-3.5 text-sm text-slate-700 transition hover:bg-slate-50"
              >
                <span>{selectedStatusLabel}</span>

                <ChevronDown
                  size={16}
                  className={`text-slate-400 transition ${
                    showStatusMenu ? "rotate-180" : ""
                  }`}
                />
              </button>

              {showStatusMenu && (
                <div className="absolute right-0 top-[calc(100%+6px)] z-30 w-full border border-slate-200 bg-white p-1 shadow-lg">
                  {statusOptions.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => {
                        setStatusFilter(option.value);
                        setShowStatusMenu(false);
                      }}
                      className={`flex w-full items-center px-3 py-2.5 text-left text-xs font-medium transition ${
                        statusFilter === option.value
                          ? "bg-slate-100 text-cyan-700"
                          : "text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* FINE FILTER */}
            <div className="relative lg:w-48">
              <button
                type="button"
                onClick={() => {
                  setShowFineMenu((current) => !current);
                  setShowStatusMenu(false);
                }}
                className="flex h-11 w-full items-center justify-between border border-slate-200 bg-white px-3.5 text-sm text-slate-700 transition hover:bg-slate-50"
              >
                <span>{selectedFineLabel}</span>

                <ChevronDown
                  size={16}
                  className={`text-slate-400 transition ${
                    showFineMenu ? "rotate-180" : ""
                  }`}
                />
              </button>

              {showFineMenu && (
                <div className="absolute right-0 top-[calc(100%+6px)] z-30 w-full border border-slate-200 bg-white p-1 shadow-lg">
                  {fineFilterOptions.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => {
                        setFineFilter(option.value);
                        setShowFineMenu(false);
                      }}
                      className={`flex w-full items-center px-3 py-2.5 text-left text-xs font-medium transition ${
                        fineFilter === option.value
                          ? "bg-slate-100 text-cyan-700"
                          : "text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {(search || statusFilter !== "ALL" || fineFilter !== "ALL") && (
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                Active filters
              </span>

              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="inline-flex items-center gap-1.5 border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                >
                  Search: {search}
                  <X size={12} />
                </button>
              )}

              {statusFilter !== "ALL" && (
                <button
                  type="button"
                  onClick={() => setStatusFilter("ALL")}
                  className="inline-flex items-center gap-1.5 border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                >
                  {selectedStatusLabel}
                  <X size={12} />
                </button>
              )}

              {fineFilter !== "ALL" && (
                <button
                  type="button"
                  onClick={() => setFineFilter("ALL")}
                  className="inline-flex items-center gap-1.5 border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                >
                  {selectedFineLabel}
                  <X size={12} />
                </button>
              )}
            </div>
          )}
        </section>

        {/* TABLE */}
        <section className="border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Borrow records
              </h2>

              <p className="mt-1 text-xs text-slate-500">
                Showing {filteredBorrows.length} of {borrows.length} records
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {stats.issueRequested > 0 && (
                <button
                  type="button"
                  onClick={() => setStatusFilter("ISSUE_REQUESTED")}
                  className="inline-flex items-center gap-1.5 border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-100"
                >
                  <BookOpen size={13} />
                  {stats.issueRequested} issue{" "}
                  {stats.issueRequested === 1 ? "request" : "requests"} pending
                </button>
              )}

              {stats.returnRequested > 0 && (
                <button
                  type="button"
                  onClick={() => setStatusFilter("RETURN_REQUESTED")}
                  className="inline-flex items-center gap-1.5 border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-100"
                >
                  <Clock3 size={13} />
                  {stats.returnRequested} return{" "}
                  {stats.returnRequested === 1 ? "request" : "requests"} pending
                </button>
              )}

              {stats.overdue > 0 && (
                <div className="hidden items-center gap-2 text-xs font-medium text-red-600 sm:flex">
                  <AlertTriangle size={14} />
                  {stats.overdue} overdue
                </div>
              )}
            </div>
          </div>

          {filteredBorrows.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center border border-slate-200 bg-slate-50 text-slate-400">
                <Search size={20} />
              </div>

              <h3 className="mt-4 text-sm font-semibold text-slate-900">
                No borrow records found
              </h3>

              <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-slate-500">
                Try changing your search term or removing the selected filters.
              </p>

              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setStatusFilter("ALL");
                  setFineFilter("ALL");
                }}
                className="mt-4 text-xs font-semibold text-cyan-700 hover:text-cyan-800"
              >
                Clear all filters
              </button>
            </div>
          ) : (
            <>
              {/* DESKTOP TABLE */}
              <div className="hidden overflow-x-auto lg:block">
                <table className="w-full min-w-[1140px] border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70">
                      <th className="px-5 py-3 text-left text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                        Student
                      </th>

                      <th className="px-5 py-3 text-left text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                        Book
                      </th>

                      <th className="px-5 py-3 text-left text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                        Borrowed
                      </th>

                      <th className="px-5 py-3 text-left text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                        Due date
                      </th>

                      <th className="px-5 py-3 text-left text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                        Returned
                      </th>

                      <th className="px-5 py-3 text-left text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                        Status
                      </th>

                      <th className="px-5 py-3 text-left text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                        Fine
                      </th>

                      <th className="px-5 py-3 text-right text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                        Action
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredBorrows.map((borrow) => (
                      <tr
                        key={borrow.id}
                        className="border-b border-slate-100 last:border-b-0 hover:bg-slate-50/50"
                      >
                        {/* STUDENT */}
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center bg-[#102022] text-[10px] font-bold text-cyan-200">
                              {borrow.student.initials}
                            </div>

                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-slate-800">
                                {borrow.student.name}
                              </p>

                              <p className="mt-0.5 truncate text-[11px] text-slate-400">
                                {borrow.student.email}
                              </p>

                              <p className="mt-1 text-[9px] font-bold uppercase tracking-[0.12em] text-slate-300">
                                {borrow.id}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* BOOK */}
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <div className="h-12 w-9 shrink-0 overflow-hidden bg-slate-100">
                              <BookCoverImage
                                src={borrow.book.cover}
                                title={borrow.book.title}
                                compact
                              />
                            </div>

                            <div className="min-w-0">
                              <p className="max-w-[180px] truncate text-xs font-semibold text-slate-800">
                                {borrow.book.title}
                              </p>

                              <p className="mt-0.5 text-[11px] text-slate-400">
                                {borrow.book.category}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* BORROW DATE */}
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-2 text-xs text-slate-600">
                            <CalendarDays
                              size={14}
                              className="text-slate-400"
                            />

                            {formatDate(borrow.borrowDate)}
                          </div>
                        </td>

                        {/* DUE DATE */}
                        <td className="px-5 py-4">
                          <div
                            className={`flex items-center gap-2 text-xs font-medium ${
                              borrow.status === "OVERDUE"
                                ? "text-red-600"
                                : "text-slate-600"
                            }`}
                          >
                            <CalendarDays size={14} />

                            {formatDate(borrow.dueDate)}
                          </div>
                        </td>

                        {/* RETURN DATE */}
                        <td className="px-5 py-4 text-xs text-slate-500">
                          {formatDate(borrow.returnDate)}
                        </td>

                        {/* STATUS */}
                        <td className="px-5 py-4">
                          <StatusBadge status={borrow.status} />
                        </td>

                        {/* FINE */}
                        <td className="px-5 py-4">
                          {borrow.fineAmount > 0 ? (
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-[#102022]">
                                  ₹{borrow.fineAmount}
                                </span>
                                <FineStatusBadge fineStatus={borrow.fineStatus} />
                              </div>

                              <p className="text-[10px] text-slate-400">
                                {borrow.overdueDays}{" "}
                                {borrow.overdueDays === 1 ? "day" : "days"}
                                {borrow.waivedAmount > 0
                                  ? ` • Waived ₹${borrow.waivedAmount}`
                                  : ""}
                              </p>

                              {borrow.remainingFine > 0 &&
                                borrow.status === "RETURNED" && (
                                  <p className="text-[10px] font-semibold text-amber-700">
                                    Due: ₹{borrow.remainingFine}
                                  </p>
                                )}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>

                        {/* ACTION */}
                        <td className="px-5 py-4 text-right">
                          {borrow.status === "ISSUE_REQUESTED" ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={approvingId === borrow.id}
                                onClick={() => handleApproveIssue(borrow)}
                                className="inline-flex items-center gap-1 bg-[#102022] px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-cyan-800 disabled:opacity-60"
                              >
                                <Check size={12} />
                                {approvingId === borrow.id
                                  ? "Approving..."
                                  : "Approve"}
                              </button>

                              <button
                                type="button"
                                disabled={approvingId === borrow.id}
                                onClick={() => openRejectModal(borrow)}
                                className="inline-flex items-center gap-1 border border-red-200 px-2.5 py-1.5 text-[11px] font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                              >
                                <X size={12} />
                                Reject
                              </button>
                            </div>
                          ) : borrow.status === "REJECTED" ? (
                            <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                              Rejected
                            </span>
                          ) : borrow.status === "RETURN_REQUESTED" ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setSelectedBorrow(borrow)}
                                className="inline-flex items-center gap-1 bg-[#102022] px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-cyan-800"
                              >
                                <Check size={12} />
                                Approve
                              </button>

                              <button
                                type="button"
                                onClick={() => openRejectReturnModal(borrow)}
                                className="inline-flex items-center gap-1 border border-red-200 px-2.5 py-1.5 text-[11px] font-semibold text-red-600 transition hover:bg-red-50"
                              >
                                <X size={12} />
                                Reject
                              </button>
                            </div>
                          ) : borrow.status !== "RETURNED" ? (
                            <button
                              type="button"
                              onClick={() => setSelectedBorrow(borrow)}
                              className="inline-flex items-center gap-1.5 border border-slate-200 px-3 py-2 text-[11px] font-semibold text-slate-700 transition hover:border-cyan-300 hover:bg-cyan-50 hover:text-cyan-700"
                            >
                              <RotateCcw size={13} />
                              Return
                            </button>
                          ) : borrow.remainingFine > 0 ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openPayModal(borrow)}
                                className="inline-flex items-center gap-1 bg-[#102022] px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-cyan-800"
                              >
                                <IndianRupee size={12} />
                                Mark Paid
                              </button>

                              <button
                                type="button"
                                onClick={() => openWaiveModal(borrow)}
                                className="inline-flex items-center gap-1 border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:border-cyan-300 hover:bg-cyan-50 hover:text-cyan-800"
                              >
                                Waive Fee
                              </button>
                            </div>
                          ) : (
                            <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-300">
                              Completed
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* MOBILE / TABLET CARDS */}
              <div className="divide-y divide-slate-100 lg:hidden">
                {filteredBorrows.map((borrow) => (
                  <article key={borrow.id} className="p-4 sm:p-5">
                    <div className="flex gap-4">
                      <div className="h-24 w-16 shrink-0 overflow-hidden bg-slate-100">
                        <BookCoverImage
                          src={borrow.book.cover}
                          title={borrow.book.title}
                          compact
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {borrow.book.title}
                            </p>

                            <p className="mt-1 text-xs text-slate-500">
                              {borrow.book.category}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <StatusBadge status={borrow.status} />
                            {borrow.fineAmount > 0 && (
                              <FineStatusBadge fineStatus={borrow.fineStatus} />
                            )}
                          </div>
                        </div>

                        <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-3">
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center bg-[#102022] text-[9px] font-bold text-cyan-200">
                            {borrow.student.initials}
                          </div>

                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-slate-700">
                              {borrow.student.name}
                            </p>

                            <p className="truncate text-[10px] text-slate-400">
                              {borrow.student.email}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-px border border-slate-200 bg-slate-200 sm:grid-cols-4">
                      <div className="bg-white p-3">
                        <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-slate-400">
                          Borrowed
                        </p>

                        <p className="mt-1 text-xs font-medium text-slate-700">
                          {formatDate(borrow.borrowDate)}
                        </p>
                      </div>

                      <div className="bg-white p-3">
                        <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-slate-400">
                          Due date
                        </p>

                        <p
                          className={`mt-1 text-xs font-medium ${
                            borrow.status === "OVERDUE"
                              ? "text-red-600"
                              : "text-slate-700"
                          }`}
                        >
                          {formatDate(borrow.dueDate)}
                        </p>
                      </div>

                      <div className="bg-white p-3">
                        <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-slate-400">
                          Returned
                        </p>

                        <p className="mt-1 text-xs font-medium text-slate-700">
                          {formatDate(borrow.returnDate)}
                        </p>
                      </div>

                      <div className="bg-white p-3">
                        <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-slate-400">
                          Fine
                        </p>

                        <p className="mt-1 text-xs font-semibold text-slate-800">
                          {borrow.fineAmount > 0
                            ? `₹${borrow.fineAmount} (${borrow.remainingFine} due)`
                            : "—"}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-slate-300">
                        {borrow.id}
                      </p>

                      {borrow.status === "ISSUE_REQUESTED" ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={approvingId === borrow.id}
                            onClick={() => handleApproveIssue(borrow)}
                            className="inline-flex items-center gap-1 bg-[#102022] px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-cyan-800 disabled:opacity-60"
                          >
                            <Check size={12} />
                            {approvingId === borrow.id
                              ? "Approving..."
                              : "Approve"}
                          </button>

                          <button
                            type="button"
                            disabled={approvingId === borrow.id}
                            onClick={() => openRejectModal(borrow)}
                            className="inline-flex items-center gap-1 border border-red-200 px-3 py-1.5 text-[11px] font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                          >
                            <X size={12} />
                            Reject
                          </button>
                        </div>
                      ) : borrow.status === "REJECTED" ? (
                        <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                          Rejected
                        </span>
                      ) : borrow.status === "RETURN_REQUESTED" ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedBorrow(borrow)}
                            className="inline-flex items-center gap-1 bg-[#102022] px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-cyan-800"
                          >
                            <Check size={12} />
                            Approve
                          </button>

                          <button
                            type="button"
                            onClick={() => openRejectReturnModal(borrow)}
                            className="inline-flex items-center gap-1 border border-red-200 px-3 py-1.5 text-[11px] font-semibold text-red-600 transition hover:bg-red-50"
                          >
                            <X size={12} />
                            Reject
                          </button>
                        </div>
                      ) : borrow.status !== "RETURNED" ? (
                        <button
                          type="button"
                          onClick={() => setSelectedBorrow(borrow)}
                          className="inline-flex items-center gap-1.5 border border-slate-200 px-3 py-2 text-[11px] font-semibold text-slate-700 transition hover:border-cyan-300 hover:bg-cyan-50 hover:text-cyan-700"
                        >
                          <RotateCcw size={13} />
                          Mark returned
                        </button>
                      ) : borrow.remainingFine > 0 ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openPayModal(borrow)}
                            className="inline-flex items-center gap-1 bg-[#102022] px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-cyan-800"
                          >
                            <IndianRupee size={12} />
                            Mark Paid
                          </button>

                          <button
                            type="button"
                            onClick={() => openWaiveModal(borrow)}
                            className="inline-flex items-center gap-1 border border-slate-200 px-3 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-50"
                          >
                            Waive Fee
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </section>

        {/* OVERDUE NOTE */}
        {stats.overdue > 0 && (
          <section className="border border-red-200 bg-red-50/70 px-5 py-4">
            <div className="flex items-start gap-3">
              <AlertTriangle
                size={18}
                className="mt-0.5 shrink-0 text-red-600"
              />

              <div>
                <p className="text-xs font-semibold text-red-800">
                  Overdue records need attention
                </p>

                <p className="mt-1 text-xs leading-5 text-red-700/80">
                  There are currently {stats.overdue} overdue{" "}
                  {stats.overdue === 1 ? "record" : "records"} accruing ₹
                  {dailyFineRate}/day. Return overdue books to freeze the fine,
                  then collect payment or apply a fee waiver.
                </p>
              </div>
            </div>
          </section>
        )}
      </div>

      {/* RETURN CONFIRMATION */}
      <ReturnModal
        borrow={selectedBorrow}
        onClose={() => {
          if (!returning) {
            setSelectedBorrow(null);
          }
        }}
        onConfirm={handleReturn}
        loading={returning}
      />

      {/* MARK FINE PAID MODAL */}
      <Modal
        isOpen={Boolean(payModalBorrow)}
        onClose={() => {
          if (!payingFine) setPayModalBorrow(null);
        }}
        title="Record Fine Payment"
        description={
          payModalBorrow
            ? `Confirm payment of ₹${payModalBorrow.remainingFine} from ${payModalBorrow.student.name}.`
            : ""
        }
        size="sm"
      >
        {payModalBorrow && (
          <form onSubmit={handlePayFine} className="space-y-4">
            <div className="border border-slate-200 bg-slate-50 p-4 text-xs">
              <p className="font-semibold text-[#102022]">
                {payModalBorrow.book.title}
              </p>
              <div className="mt-2 flex justify-between text-slate-600">
                <span>Total fine ({payModalBorrow.overdueDays} days)</span>
                <span>₹{payModalBorrow.fineAmount}</span>
              </div>
              {payModalBorrow.waivedAmount > 0 && (
                <div className="mt-1 flex justify-between text-emerald-700">
                  <span>Waived</span>
                  <span>-₹{payModalBorrow.waivedAmount}</span>
                </div>
              )}
              <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-[#102022]">
                <span>Amount to collect</span>
                <span>₹{payModalBorrow.remainingFine}</span>
              </div>
            </div>

            <div>
              <label
                htmlFor="adminPaymentNote"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Payment note / receipt (optional)
              </label>
              <input
                id="adminPaymentNote"
                type="text"
                value={paymentNote}
                onChange={(e) => setPaymentNote(e.target.value)}
                placeholder="e.g. Paid in cash at library desk"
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
                onClick={() => setPayModalBorrow(null)}
                disabled={payingFine}
                className="border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={payingFine}
                className="inline-flex items-center justify-center gap-2 bg-[#102022] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-cyan-800 disabled:opacity-60"
              >
                <IndianRupee size={14} />
                {payingFine
                  ? "Saving..."
                  : `Confirm ₹${payModalBorrow.remainingFine} Paid`}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* WAIVE FEE MODAL */}
      <Modal
        isOpen={Boolean(waiveModalBorrow)}
        onClose={() => {
          if (!waivingFine) setWaiveModalBorrow(null);
        }}
        title="Waive Overdue Fee"
        description={
          waiveModalBorrow
            ? `Waive full or partial fine for ${waiveModalBorrow.student.name}.`
            : ""
        }
        size="sm"
      >
        {waiveModalBorrow && (
          <form onSubmit={handleWaiveFine} className="space-y-4">
            <div className="border border-slate-200 bg-slate-50 p-4 text-xs">
              <p className="font-semibold text-[#102022]">
                {waiveModalBorrow.book.title}
              </p>
              <div className="mt-2 flex justify-between text-slate-600">
                <span>Remaining fine</span>
                <span className="font-bold text-[#102022]">
                  ₹{waiveModalBorrow.remainingFine}
                </span>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold text-slate-700">
                Waiver type
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setWaiveType("full")}
                  className={`border px-3 py-2 text-xs font-semibold transition ${
                    waiveType === "full"
                      ? "border-[#102022] bg-[#102022] text-white"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  Full Waiver (₹{waiveModalBorrow.remainingFine})
                </button>
                <button
                  type="button"
                  onClick={() => setWaiveType("partial")}
                  className={`border px-3 py-2 text-xs font-semibold transition ${
                    waiveType === "partial"
                      ? "border-[#102022] bg-[#102022] text-white"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  Partial Waiver
                </button>
              </div>
            </div>

            {waiveType === "partial" && (
              <div>
                <label
                  htmlFor="waiveAmount"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Amount to waive (₹)
                </label>
                <input
                  id="waiveAmount"
                  type="number"
                  min="1"
                  max={waiveModalBorrow.remainingFine}
                  step="1"
                  value={waiveAmount}
                  onChange={(e) => setWaiveAmount(e.target.value)}
                  className="h-10 w-full border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-cyan-700"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="waiveReason"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Reason for waiver (optional)
              </label>
              <input
                id="waiveReason"
                type="text"
                value={waiveReason}
                onChange={(e) => setWaiveReason(e.target.value)}
                placeholder="e.g. Medical leave / First-time grace"
                maxLength={500}
                className="h-10 w-full border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-cyan-700"
              />
            </div>

            {waiveError && (
              <div className="border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {waiveError}
              </div>
            )}

            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setWaiveModalBorrow(null)}
                disabled={waivingFine}
                className="border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={waivingFine}
                className="inline-flex items-center justify-center gap-2 bg-[#102022] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-cyan-800 disabled:opacity-60"
              >
                <BadgeCheck size={14} />
                {waivingFine ? "Applying..." : "Apply Waiver"}
              </button>
            </div>
          </form>
        )}
      </Modal>
      {/* REJECT ISSUE REQUEST MODAL */}
      <Modal
        isOpen={Boolean(rejectModalBorrow)}
        onClose={() => {
          if (!rejecting) setRejectModalBorrow(null);
        }}
        title="Reject Issue Request"
        description={
          rejectModalBorrow
            ? `Reject ${rejectModalBorrow.student.name}'s request for "${rejectModalBorrow.book.title}".`
            : ""
        }
        size="sm"
      >
        {rejectModalBorrow && (
          <form onSubmit={handleRejectIssue} className="space-y-4">
            <div>
              <label
                htmlFor="rejectReason"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Reason for rejection (optional)
              </label>
              <input
                id="rejectReason"
                type="text"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g. Reference copy only / Overdue limit"
                maxLength={500}
                className="h-10 w-full border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-cyan-700"
              />
            </div>

            {rejectError && (
              <div className="border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {rejectError}
              </div>
            )}

            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setRejectModalBorrow(null)}
                disabled={rejecting}
                className="border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={rejecting}
                className="inline-flex items-center justify-center gap-2 bg-red-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-red-700 disabled:opacity-60"
              >
                <X size={14} />
                {rejecting ? "Rejecting..." : "Confirm Rejection"}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* REJECT RETURN REQUEST MODAL */}
      <Modal
        isOpen={Boolean(rejectReturnModalBorrow)}
        onClose={() => {
          if (!rejectingReturn) setRejectReturnModalBorrow(null);
        }}
        title="Reject Return Request"
        description={
          rejectReturnModalBorrow
            ? `Reject ${rejectReturnModalBorrow.student.name}'s return request for "${rejectReturnModalBorrow.book.title}".`
            : ""
        }
        size="sm"
      >
        {rejectReturnModalBorrow && (
          <form onSubmit={handleRejectReturn} className="space-y-4">
            <div className="border-l-2 border-amber-400 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
              The book will remain active on the student's account until they
              physically hand it over.
            </div>

            <div>
              <label
                htmlFor="rejectReturnReason"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Reason (optional)
              </label>
              <input
                id="rejectReturnReason"
                type="text"
                value={rejectReturnReason}
                onChange={(e) => setRejectReturnReason(e.target.value)}
                placeholder="e.g. Book not handed over at library desk"
                maxLength={500}
                className="h-10 w-full border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-cyan-700"
              />
            </div>

            {rejectReturnError && (
              <div className="border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {rejectReturnError}
              </div>
            )}

            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setRejectReturnModalBorrow(null)}
                disabled={rejectingReturn}
                className="border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={rejectingReturn}
                className="inline-flex items-center justify-center gap-2 bg-red-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-red-700 disabled:opacity-60"
              >
                <X size={14} />
                {rejectingReturn ? "Rejecting..." : "Reject Return"}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
