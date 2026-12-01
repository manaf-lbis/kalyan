import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/db";
import type {
  BulkDraftPatchInput,
  BulkDraftReplaceInput,
} from "@/lib/validation";
import { BulkDraftModel } from "@/models/BulkDraft";
import type { BulkDraftDTO, IBulkDraftRepository } from "./interfaces";

const SINGLETON_KEY = "workspace-default";

export class MongooseBulkDraftRepository implements IBulkDraftRepository {
  async getDraft(): Promise<BulkDraftDTO> {
    await connectToDatabase();
    const doc = await BulkDraftModel.findOne({ key: SINGLETON_KEY })
      .lean()
      .exec();

    if (!doc) {
      return {
        defaultBook: "1",
        defaultPage: "1",
        items: [],
        updatedAt: null,
      };
    }

    return {
      defaultBook: doc.defaultBook === "2" ? "2" : "1",
      defaultPage: doc.defaultPage ?? "1",
      items: (doc.items ?? []).map((item) => ({
        rowId: item.rowId,
        name: item.name ?? "",
        address: item.address ?? "",
        amount: item.amount ?? "",
        bookNumber: item.bookNumber ?? "1",
        pageNumber: item.pageNumber ?? "1",
        remarks: item.remarks ?? "",
        returned: Boolean(item.returned),
        returnedAmount: item.returnedAmount ?? "0",
      })),
      updatedAt: doc.updatedAt ? doc.updatedAt.toISOString() : null,
    };
  }

  async replaceDraft(input: BulkDraftReplaceInput): Promise<BulkDraftDTO> {
    await connectToDatabase();
    const updated = await BulkDraftModel.findOneAndUpdate(
      { key: SINGLETON_KEY },
      {
        $set: {
          key: SINGLETON_KEY,
          defaultBook: input.defaultBook,
          defaultPage: input.defaultPage,
          items: input.items,
        },
      },
      { upsert: true, new: true, runValidators: true }
    )
      .lean()
      .exec();

    return {
      defaultBook: updated?.defaultBook === "2" ? "2" : "1",
      defaultPage: updated?.defaultPage ?? input.defaultPage,
      items: input.items,
      updatedAt: updated?.updatedAt
        ? updated.updatedAt.toISOString()
        : new Date().toISOString(),
    };
  }

  async patchDraft(
    input: BulkDraftPatchInput
  ): Promise<{ updatedAt: string }> {
    await connectToDatabase();

    const setFields: Record<string, unknown> = {};
    if (input.defaultBook !== undefined) {
      setFields.defaultBook = input.defaultBook;
    }
    if (input.defaultPage !== undefined) {
      setFields.defaultPage = input.defaultPage;
    }

    if (input.updateItem) {
      const { rowId, changes } = input.updateItem;
      for (const [k, v] of Object.entries(changes)) {
        if (v !== undefined) {
          setFields[`items.$[elem].${k}`] = v;
        }
      }

      await BulkDraftModel.updateOne(
        { key: SINGLETON_KEY },
        { $set: setFields },
        {
          arrayFilters: [mongoose.trusted({ "elem.rowId": String(rowId) })],
          runValidators: true,
        }
      ).exec();
    } else if (Object.keys(setFields).length > 0) {
      await BulkDraftModel.updateOne(
        { key: SINGLETON_KEY },
        { $set: setFields },
        { upsert: true, runValidators: true }
      ).exec();
    }

    if (input.removeRowId) {
      await BulkDraftModel.updateOne(
        { key: SINGLETON_KEY },
        { $pull: { items: { rowId: String(input.removeRowId) } } }
      ).exec();
    }

    return { updatedAt: new Date().toISOString() };
  }

  async clearDraft(): Promise<void> {
    await connectToDatabase();
    await BulkDraftModel.updateOne(
      { key: SINGLETON_KEY },
      { $set: { items: [] } }
    ).exec();
  }
}
