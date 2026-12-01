import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },

    title: { type: String, required: true, trim: true },

    message: { type: String, required: true, trim: true },

    type: {
      type: String,
      enum: ["deadline", "status", "system", "reminder", "application", "document", "match", "account", "security", "in_app"],
      required: true
    },

    category: {
      type: String,
      enum: [
        "application",
        "document",
        "deadline",
        "match",
        "account",
        "security",
        "system",
        "new_matches",
        "application_updates",
        "document_updates",
        "deadline_reminders"
      ],
      default: "system"
    },

    dedupeKey: {
      type: String,
      index: true
    },

    link: {
      type: String,
      trim: true,
      default: null
    },

    read: { type: Boolean, default: false },

    scholarshipId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Scholarship"
    },

    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Application"
    }
  },
  { timestamps: true }
);

notificationSchema.virtual("created_at").get(function () {
  return this.createdAt;
});

notificationSchema.set("toJSON", { virtuals: true });
notificationSchema.set("toObject", { virtuals: true });

notificationSchema.index({ userId: 1, read: 1 });

const Notification = mongoose.model("Notification", notificationSchema);

export default Notification;
