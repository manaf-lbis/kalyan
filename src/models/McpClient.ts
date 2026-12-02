import mongoose, { Schema, type Model } from "mongoose";

export interface IMcpClient {
  key: string;
  clientId: string;
  secretHash: string;
  secretPrefix: string;
  isRevoked: boolean;
  revokedAt: Date | null;
  lastUsedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const McpClientSchema = new Schema<IMcpClient>(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: "workspace-default",
    },
    clientId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      maxlength: 80,
    },
    secretHash: {
      type: String,
      required: true,
      select: false,
    },
    secretPrefix: {
      type: String,
      required: true,
      maxlength: 24,
    },
    isRevoked: {
      type: Boolean,
      default: false,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    lastUsedAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: "mcp_clients",
    timestamps: true,
    strict: "throw",
  }
);

export const McpClientModel: Model<IMcpClient> =
  (mongoose.models.McpClient as Model<IMcpClient>) ||
  mongoose.model<IMcpClient>("McpClient", McpClientSchema);
