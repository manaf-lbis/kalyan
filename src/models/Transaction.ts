import mongoose, { Schema, type Model } from "mongoose";
import { buildPhoneticKey } from "@/lib/phonetic";

export interface ITransaction {
  _id: mongoose.Types.ObjectId;
  name: string;
  address: string;
  amount: number;
  bookNumber: number;
  pageNumber: number;
  remarks: string;
  returned: boolean;
  returnedAmount: number;
  phoneticKey: string;
  batchId?: string;
  isDeleted: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const TransactionSchema = new Schema<ITransaction>(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      maxlength: [120, "Name cannot exceed 120 characters"],
    },
    address: {
      type: String,
      default: "",
      trim: true,
      maxlength: [200, "Address cannot exceed 200 characters"],
    },
    amount: {
      type: Number,
      required: [true, "Amount is required"],
      min: [0, "Amount cannot be negative"],
    },
    bookNumber: {
      type: Number,
      required: [true, "Book number is required"],
      default: 1,
      min: [1, "Book number must be 1 or 2"],
      max: [2, "Book number must be 1 or 2"],
      validate: {
        validator: Number.isInteger,
        message: "Book number must be 1 or 2",
      },
    },
    pageNumber: {
      type: Number,
      required: [true, "Page number is required"],
      min: [1, "Page number must be at least 1"],
      validate: {
        validator: Number.isInteger,
        message: "Page number must be an integer",
      },
    },
    remarks: {
      type: String,
      default: "",
      trim: true,
      maxlength: [300, "Remarks cannot exceed 300 characters"],
    },
    returned: {
      type: Boolean,
      default: false,
    },
    returnedAmount: {
      type: Number,
      default: 0,
      min: [0, "Returned amount cannot be negative"],
    },
    phoneticKey: {
      type: String,
      default: "",
      select: false,
    },
    batchId: {
      type: String,
      select: false,
      index: { sparse: true },
    },
    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
      select: false,
    },
    deletedAt: {
      type: Date,
      default: null,
      select: false,
    },
  },
  {
    collection: "transactions",
    timestamps: true,
    strict: "throw",
    toJSON: {
      transform(_doc, ret) {
        const obj = ret as Record<string, unknown>;
        delete obj.phoneticKey;
        delete obj.batchId;
        delete obj.isDeleted;
        delete obj.deletedAt;
        delete obj.__v;
        return obj;
      },
    },
  }
);

// Required database indexes
TransactionSchema.index({ bookNumber: 1, pageNumber: 1, createdAt: -1 });
TransactionSchema.index({ pageNumber: 1, createdAt: -1 });
TransactionSchema.index({ returned: 1, amount: -1 });
TransactionSchema.index(
  {
    name: "text",
    address: "text",
    remarks: "text",
    phoneticKey: "text",
  },
  {
    name: "transaction_search_text_idx",
    weights: {
      name: 10,
      phoneticKey: 6,
      address: 4,
      remarks: 2,
    },
  }
);

// Auto-generate phoneticKey on save
TransactionSchema.pre("save", function () {
  this.phoneticKey = buildPhoneticKey(this.name, this.address, this.remarks);
});

// Auto-generate phoneticKey on insertMany
TransactionSchema.pre("insertMany", function (docs: Array<Partial<ITransaction>>) {
  for (const doc of docs) {
    doc.phoneticKey = buildPhoneticKey(
      doc.name ?? "",
      doc.address ?? "",
      doc.remarks ?? ""
    );
  }
});

export const TransactionModel: Model<ITransaction> =
  (mongoose.models.Transaction as Model<ITransaction>) ||
  mongoose.model<ITransaction>("Transaction", TransactionSchema);
