import mongoose from "mongoose";

const librarySettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: "default",
      unique: true,
      trim: true,
    },

    dailyFineRate: {
      type: Number,
      required: [true, "Daily fine rate is required"],
      min: [1, "Daily fine rate must be at least 1"],
      max: [10000, "Daily fine rate cannot exceed 10000"],
    },

    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

const LibrarySettings = mongoose.model(
  "LibrarySettings",
  librarySettingsSchema
);

export default LibrarySettings;
