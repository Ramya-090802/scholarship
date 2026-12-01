import mongoose from "mongoose";

const applicationNoteSchema = new mongoose.Schema(
  {
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Application",
      required: true,
      index: true,
    },
    authorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    note: {
      type: String,
      required: true,
      trim: true,
    },
  },
  { timestamps: true }
);

applicationNoteSchema.index({ applicationId: 1, createdAt: -1 });

const ApplicationNote = mongoose.model("ApplicationNote", applicationNoteSchema);

export default ApplicationNote;
