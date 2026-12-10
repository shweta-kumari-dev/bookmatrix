import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Recipient is required"],
    },

    type: {
      type: String,
      enum: [
        "issue_requested",
        "issue_approved",
        "issue_rejected",
        "borrow_issued",
        "return_requested",
        "return_rejected",
        "book_returned",
        "book_overdue",
        "fine_paid",
        "fine_waived",
        "system",
      ],
      default: "system",
    },

    title: {
      type: String,
      required: [true, "Notification title is required"],
      trim: true,
      maxlength: 140,
    },

    message: {
      type: String,
      required: [true, "Notification message is required"],
      trim: true,
      maxlength: 500,
    },

    relatedBorrow: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Borrow",
      default: null,
    },

    isRead: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

notificationSchema.index({ recipient: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ relatedBorrow: 1, type: 1, recipient: 1 });

const Notification = mongoose.model("Notification", notificationSchema);

export default Notification;
