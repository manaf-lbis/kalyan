import { connectToDatabase } from "@/lib/db";
import { DEFAULT_SETTINGS, type LedgerSettings } from "@/lib/validation";
import { SettingsModel } from "@/models/Settings";
import type { ISettingsRepository } from "./interfaces";

const SINGLETON_KEY = "workspace-default";

export class MongooseSettingsRepository implements ISettingsRepository {
  async getSettings(): Promise<LedgerSettings> {
    await connectToDatabase();
    const doc = await SettingsModel.findOne({ key: SINGLETON_KEY })
      .lean()
      .exec();

    if (!doc) {
      return DEFAULT_SETTINGS;
    }

    return {
      theme: doc.theme ?? DEFAULT_SETTINGS.theme,
      density: doc.density ?? DEFAULT_SETTINGS.density,
      currencyFormat: doc.currencyFormat ?? DEFAULT_SETTINGS.currencyFormat,
      returnedYesColor:
        doc.returnedYesColor ?? DEFAULT_SETTINGS.returnedYesColor,
      returnedNoColor: doc.returnedNoColor ?? DEFAULT_SETTINGS.returnedNoColor,
      showRemarks: doc.showRemarks ?? DEFAULT_SETTINGS.showRemarks,
      showAddress: doc.showAddress ?? DEFAULT_SETTINGS.showAddress,
    };
  }

  async saveSettings(settings: LedgerSettings): Promise<LedgerSettings> {
    await connectToDatabase();
    const updated = await SettingsModel.findOneAndUpdate(
      { key: SINGLETON_KEY },
      { $set: { ...settings, key: SINGLETON_KEY } },
      { upsert: true, new: true, runValidators: true }
    )
      .lean()
      .exec();

    if (!updated) {
      return settings;
    }

    return {
      theme: updated.theme,
      density: updated.density,
      currencyFormat: updated.currencyFormat,
      returnedYesColor: updated.returnedYesColor,
      returnedNoColor: updated.returnedNoColor,
      showRemarks: updated.showRemarks,
      showAddress: updated.showAddress,
    };
  }
}
