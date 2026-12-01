import mongoose, { Schema, type Model } from "mongoose";
import type { BulkDraftItemDTO } from "@/lib/validation";

export interface IBulkDraftDocument {
  key: string;
  defaultBook: "1" | "2";
  defaultPage: string;
  items: BulkDraftItemDTO[];
  updatedAt: Date;
}

const BulkDraftItemSchema = new Schema<BulkDraftItemDTO>(
  {
    rowId: { type: String, required: true, maxlength: 64 },
    name: { type: String, default: "", maxlength: 120 },
    address: { type: String, default: "", maxlength: 200 },
    amount: { type: String, default: "", maxlength: 20 },
    bookNumber: { type: String, default: "1", maxlength: 4 },
    pageNumber: { type: String, default: "1", maxlength: 10 },
    remarks: { type: String, default: "", maxlength: 300 },
    returned: { type: Boolean, default: false },
    returnedAmount: { type: String, default: "0", maxlength: 20 },
  },
  { _id: false, strict: "throw" }
);

const BulkDraftSchema = new Schema<IBulkDraftDocument>(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: "workspace-default",
    },
    defaultBook: {
      type: String,
      enum: ["1", "2"],
      default: "1",
    },
    defaultPage: {
      type: String,
      default: "1",
      maxlength: 10,
    },
    items: {
      type: [BulkDraftItemSchema],
      default: [],
    },
  },
  {
    collection: "bulk_drafts",
    timestamps: { createdAt: false, updatedAt: true },
    strict: "throw",
  }
);

export const BulkDraftModel: Model<IBulkDraftDocument> =
  (mongoose.models.BulkDraft as Model<IBulkDraftDocument>) ||
  mongoose.model<IBulkDraftDocument>("BulkDraft", BulkDraftSchema);
