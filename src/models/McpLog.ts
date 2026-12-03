import mongoose, { Schema, type Model } from "mongoose";

export type McpLogEvent =
  | "token_issued"
  | "token_denied"
  | "tool_call"
  | "tool_error"
  | "client_regenerated"
  | "client_revoked";

export interface IMcpLog {
  _id: mongoose.Types.ObjectId;
  event: McpLogEvent;
  toolName: string;
  status: "success" | "error" | "denied";
  detail: string;
  ip: string;
  isDeleted: boolean;
  deletedAt: Date | null;
  createdAt: Date;
}

const McpLogSchema = new Schema<IMcpLog>(
  {
    event: {
      type: String,
      required: true,
      enum: [
        "token_issued",
        "token_denied",
        "tool_call",
        "tool_error",
        "client_regenerated",
        "client_revoked",
      ],
    },
    toolName: {
      type: String,
      default: "",
      maxlength: 80,
    },
    status: {
      type: String,
      required: true,
      enum: ["success", "error", "denied"],
    },
    detail: {
      type: String,
      default: "",
      maxlength: 300,
    },
    ip: {
      type: String,
      default: "unknown",
      maxlength: 64,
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
    collection: "mcp_logs",
    timestamps: { createdAt: true, updatedAt: false },
    strict: "throw",
  }
);

McpLogSchema.index({ createdAt: -1 });

export const McpLogModel: Model<IMcpLog> =
  (mongoose.models.McpLog as Model<IMcpLog>) ||
  mongoose.model<IMcpLog>("McpLog", McpLogSchema);
