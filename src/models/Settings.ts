import mongoose, { Schema, type Model } from "mongoose";
import { DEFAULT_SETTINGS, type LedgerSettings } from "@/lib/validation";

export interface ISettingsDocument extends LedgerSettings {
  key: string;
  updatedAt: Date;
}

const SettingsSchema = new Schema<ISettingsDocument>(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: "workspace-default",
    },
    theme: {
      type: String,
      enum: ["monochrome", "emerald-kerala", "warm-terracotta", "midnight-oled"],
      default: DEFAULT_SETTINGS.theme,
    },
    density: {
      type: String,
      enum: ["comfortable", "compact"],
      default: DEFAULT_SETTINGS.density,
    },
    currencyFormat: {
      type: String,
      enum: ["en-IN", "plain"],
      default: DEFAULT_SETTINGS.currencyFormat,
    },
    returnedYesColor: {
      type: String,
      default: DEFAULT_SETTINGS.returnedYesColor,
    },
    returnedNoColor: {
      type: String,
      default: DEFAULT_SETTINGS.returnedNoColor,
    },
    showRemarks: {
      type: Boolean,
      default: DEFAULT_SETTINGS.showRemarks,
    },
    showAddress: {
      type: Boolean,
      default: DEFAULT_SETTINGS.showAddress,
    },
  },
  {
    collection: "settings",
    timestamps: { createdAt: false, updatedAt: true },
    strict: "throw",
  }
);

export const SettingsModel: Model<ISettingsDocument> =
  (mongoose.models.Settings as Model<ISettingsDocument>) ||
  mongoose.model<ISettingsDocument>("Settings", SettingsSchema);
