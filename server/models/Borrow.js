import mongoose from "mongoose";

const borrowSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User is required"],
    },

    book: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Book",
      required: [true, "Book is required"],
    },

    borrowDate: {
      type: Date,
      default: Date.now,
      required: true,
    },

   dueDate: {
  type: Date,
  required: [true, "Due date is required"],
  validate: {
    validator: function (value) {
      return value > this.borrowDate;
    },
    message: "Due date must be after borrow date",
  },
},

    returnDate: {
      type: Date,
      default: null,
    },

    returnRequestedAt: {
      type: Date,
      default: null,
    },

    returnRejectedAt: {
      type: Date,
      default: null,
    },

    returnRejectionReason: {
      type: String,
      default: "",
      trim: true,
      maxlength: [500, "Return rejection reason cannot exceed 500 characters"],
    },

    approvedAt: {
      type: Date,
      default: null,
    },

    rejectedAt: {
      type: Date,
      default: null,
    },

    rejectionReason: {
      type: String,
      default: "",
      trim: true,
      maxlength: [500, "Rejection reason cannot exceed 500 characters"],
    },

    status: {
      type: String,
      enum: [
        "issue_requested",
        "borrowed",
        "return_requested",
        "returned",
        "overdue",
        "rejected",
      ],
      default: "issue_requested",
    },

    finePerDay: {
      type: Number,
      default: 0,
      min: [0, "Daily fine rate cannot be negative"],
    },

    fineAmount: {
      type: Number,
      default: 0,
      min: [0, "Fine amount cannot be negative"],
    },

    waivedAmount: {
      type: Number,
      default: 0,
      min: [0, "Waived amount cannot be negative"],
    },

    finePaidAmount: {
      type: Number,
      default: 0,
      min: [0, "Paid amount cannot be negative"],
    },

    fineStatus: {
      type: String,
      enum: ["none", "pending", "paid", "waived"],
      default: "none",
    },

    finePaidAt: {
      type: Date,
      default: null,
    },

    fineWaivedAt: {
      type: Date,
      default: null,
    },

    fineWaivedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    fineWaiveReason: {
      type: String,
      default: "",
      trim: true,
      maxlength: [500, "Waive reason cannot exceed 500 characters"],
    },

    finePaymentNote: {
      type: String,
      default: "",
      trim: true,
      maxlength: [500, "Payment note cannot exceed 500 characters"],
    },
  },
  {
    timestamps: true,
  }
);

borrowSchema.index({ user: 1, status: 1 });
borrowSchema.index({ book: 1, status: 1 });
borrowSchema.index({ dueDate: 1, status: 1 });
borrowSchema.index({ user: 1, fineStatus: 1 });
borrowSchema.index({ fineStatus: 1 });

const Borrow = mongoose.model("Borrow", borrowSchema);

export default Borrow;