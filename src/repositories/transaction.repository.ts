import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { buildPhoneticKey } from "@/lib/phonetic";
import { TransactionModel, type ITransaction } from "@/models/Transaction";
import type {
  TransactionInput,
  TransactionUpdateInput,
} from "@/lib/validation";
import type {
  BulkInsertResult,
  LedgerKpiSummary,
  TransactionDTO,
  TransactionListResult,
  TransactionQueryFilters,
} from "@/types/ledger";
import type { ITransactionRepository } from "./interfaces";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function toTransactionDTO(doc: ITransaction): TransactionDTO {
  return {
    id: String(doc._id),
    name: doc.name,
    address: doc.address ?? "",
    amount: doc.amount,
    bookNumber: doc.bookNumber ?? 1,
    pageNumber: doc.pageNumber,
    remarks: doc.remarks ?? "",
    returned: Boolean(doc.returned),
    returnedAmount: doc.returnedAmount ?? (doc.returned ? doc.amount : 0),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export class MongooseTransactionRepository implements ITransactionRepository {
  async findManyAndSummarize(
    filters: TransactionQueryFilters
  ): Promise<TransactionListResult> {
    await connectToDatabase();

    const query: Record<string, unknown> = {
      isDeleted: mongoose.trusted({ $ne: true }),
    };

    if (typeof filters.bookNumber === "number") {
      query.bookNumber = filters.bookNumber;
    }

    if (typeof filters.pageNumber === "number") {
      query.pageNumber = filters.pageNumber;
    }

    if (filters.returned === "true") {
      query.returned = true;
    } else if (filters.returned === "false") {
      query.returned = false;
    }

    const searchRaw = String(filters.q ?? "").trim();
    if (searchRaw.length > 0) {
      const escaped = escapeRegex(searchRaw);
      const phoneticQuery = buildPhoneticKey(searchRaw);
      const orClauses: Array<Record<string, unknown>> = [
        { name: mongoose.trusted({ $regex: escaped, $options: "i" }) },
        { address: mongoose.trusted({ $regex: escaped, $options: "i" }) },
        { remarks: mongoose.trusted({ $regex: escaped, $options: "i" }) },
      ];

      if (phoneticQuery.length > 0) {
        for (const token of phoneticQuery.split(" ")) {
          if (token.length >= 2) {
            orClauses.push({
              phoneticKey: mongoose.trusted({
                $regex: escapeRegex(token),
                $options: "i",
              }),
            });
          }
        }
      }

      query.$or = orClauses;
    }

    const [docs, totalMatching, kpi] = await Promise.all([
      TransactionModel.find(query)
        .sort({ bookNumber: 1, pageNumber: 1, createdAt: -1 })
        .skip(filters.skip)
        .limit(filters.limit)
        .exec(),
      TransactionModel.countDocuments(query).exec(),
      this.getKpiSummary(),
    ]);

    return {
      items: docs.map(toTransactionDTO),
      totalMatching,
      kpi,
    };
  }

  async getKpiSummary(): Promise<LedgerKpiSummary> {
    await connectToDatabase();

    const rows = await TransactionModel.aggregate<{
      _id: boolean;
      totalAmount: number;
      returnedSum: number;
      count: number;
    }>([
      {
        $match: { isDeleted: { $ne: true } },
      },
      {
        $group: {
          _id: "$returned",
          totalAmount: { $sum: "$amount" },
          returnedSum: {
            $sum: {
              $cond: [
                { $gt: ["$returnedAmount", 0] },
                "$returnedAmount",
                "$amount",
              ],
            },
          },
          count: { $sum: 1 },
        },
      },
    ]).exec();

    let totalReceivedAmount = 0;
    let returnedAmount = 0;
    let returnedCount = 0;
    let pendingAmount = 0;
    let pendingCount = 0;

    for (const row of rows) {
      totalReceivedAmount += row.totalAmount;
      if (row._id === true) {
        returnedAmount = row.returnedSum;
        returnedCount = row.count;
      } else {
        pendingAmount = row.totalAmount;
        pendingCount = row.count;
      }
    }

    return {
      totalReceivedAmount,
      totalCount: returnedCount + pendingCount,
      returnedAmount,
      returnedCount,
      pendingAmount,
      pendingCount,
    };
  }

  async create(input: TransactionInput): Promise<TransactionDTO> {
    await connectToDatabase();
    const doc = new TransactionModel({
      name: input.name,
      address: input.address,
      amount: input.amount,
      bookNumber: input.bookNumber,
      pageNumber: input.pageNumber,
      remarks: input.remarks,
      returned: input.returned,
      returnedAmount: input.returned ? input.returnedAmount : 0,
      isDeleted: false,
      deletedAt: null,
    });
    const saved = await doc.save();
    return toTransactionDTO(saved);
  }

  async updateById(
    id: string,
    input: TransactionUpdateInput
  ): Promise<TransactionDTO | null> {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return null;
    }
    await connectToDatabase();

    const existing = await TransactionModel.findOne({
      _id: id,
      isDeleted: mongoose.trusted({ $ne: true }),
    }).exec();
    if (!existing) {
      return null;
    }

    if (input.name !== undefined) existing.name = input.name;
    if (input.address !== undefined) existing.address = input.address;
    if (input.amount !== undefined) existing.amount = input.amount;
    if (input.bookNumber !== undefined) existing.bookNumber = input.bookNumber;
    if (input.pageNumber !== undefined) existing.pageNumber = input.pageNumber;
    if (input.remarks !== undefined) existing.remarks = input.remarks;
    if (input.returned !== undefined) existing.returned = input.returned;
    if (input.returnedAmount !== undefined) {
      existing.returnedAmount = input.returnedAmount;
    }
    if (existing.returned === false) {
      existing.returnedAmount = 0;
    }

    const saved = await existing.save();
    return toTransactionDTO(saved);
  }

  async deleteById(id: string): Promise<boolean> {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return false;
    }
    await connectToDatabase();
    const res = await TransactionModel.updateOne(
      { _id: id, isDeleted: mongoose.trusted({ $ne: true }) },
      { $set: { isDeleted: true, deletedAt: new Date() } }
    ).exec();
    return res.modifiedCount === 1;
  }

  async bulkInsert(
    items: TransactionInput[],
    batchId: string
  ): Promise<BulkInsertResult> {
    await connectToDatabase();

    const docsToInsert = items.map((item) => ({
      name: item.name,
      address: item.address,
      amount: item.amount,
      bookNumber: item.bookNumber,
      pageNumber: item.pageNumber,
      remarks: item.remarks,
      returned: item.returned,
      returnedAmount: item.returned ? item.returnedAmount : 0,
      batchId,
      isDeleted: false,
      deletedAt: null,
    }));

    const inserted = await TransactionModel.insertMany(docsToInsert, {
      ordered: true,
    });

    const totalAmount = items.reduce((sum, item) => sum + item.amount, 0);

    return {
      insertedCount: inserted.length,
      batchId,
      totalAmount,
    };
  }

  async deleteByBatchId(batchId: string): Promise<number> {
    await connectToDatabase();
    const res = await TransactionModel.updateMany(
      {
        batchId: String(batchId),
        isDeleted: mongoose.trusted({ $ne: true }),
      },
      { $set: { isDeleted: true, deletedAt: new Date() } }
    ).exec();
    return res.modifiedCount ?? 0;
  }

  async findAllForExport(): Promise<TransactionDTO[]> {
    await connectToDatabase();
    const docs = await TransactionModel.find({
      isDeleted: mongoose.trusted({ $ne: true }),
    })
      .sort({ bookNumber: 1, pageNumber: 1, createdAt: 1 })
      .exec();
    return docs.map(toTransactionDTO);
  }
}
