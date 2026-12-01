import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/db";
import {
  buildConsonantSkeleton,
  normalizeMalayalamToken,
} from "@/lib/phonetic";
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

function scoreTransactionMatch(
  doc: ITransaction,
  fullQuery: string,
  tokens: string[]
): number {
  const nameLower = doc.name.toLowerCase();
  const addrLower = (doc.address ?? "").toLowerCase();
  const remarksLower = (doc.remarks ?? "").toLowerCase();
  const phoneticLower = (doc.phoneticKey ?? "").toLowerCase();

  let score = 0;

  if (nameLower === fullQuery) score += 120;
  else if (nameLower.startsWith(fullQuery)) score += 75;
  else if (nameLower.includes(fullQuery)) score += 55;

  if (addrLower === fullQuery) score += 100;
  else if (addrLower.startsWith(fullQuery)) score += 65;
  else if (addrLower.includes(fullQuery)) score += 45;

  for (const token of tokens) {
    if (nameLower.includes(token)) score += 30;
    if (addrLower.includes(token)) score += 25;
    if (remarksLower.includes(token)) score += 12;

    const norm = normalizeMalayalamToken(token);
    if (norm && phoneticLower.includes(norm)) score += 18;

    const skel = buildConsonantSkeleton(norm);
    if (skel.length >= 2 && phoneticLower.includes(skel)) score += 10;

    if (/^\d+$/.test(token) && doc.amount === Number(token)) {
      score += 20;
    }
  }

  return score;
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

    const searchRaw = String(filters.q ?? "").trim().toLowerCase();
    const tokens = searchRaw
      .split(/\s+/)
      .map((t) => t.trim())
      .filter(Boolean);

    if (tokens.length > 0) {
      const andClauses: Array<Record<string, unknown>> = [];

      for (const token of tokens) {
        const escaped = escapeRegex(token);
        const norm = normalizeMalayalamToken(token);
        const skel = buildConsonantSkeleton(norm);

        const tokenOr: Array<Record<string, unknown>> = [
          { name: mongoose.trusted({ $regex: escaped, $options: "i" }) },
          { address: mongoose.trusted({ $regex: escaped, $options: "i" }) },
          { remarks: mongoose.trusted({ $regex: escaped, $options: "i" }) },
        ];

        if (norm.length >= 2) {
          tokenOr.push({
            phoneticKey: mongoose.trusted({
              $regex: escapeRegex(norm),
              $options: "i",
            }),
          });
        }

        if (skel.length >= 2 && skel !== norm) {
          tokenOr.push({
            phoneticKey: mongoose.trusted({
              $regex: escapeRegex(skel),
              $options: "i",
            }),
          });
        }

        if (/^\d+$/.test(token)) {
          tokenOr.push({ amount: Number(token) });
        }

        andClauses.push({ $or: tokenOr });
      }

      query.$and = andClauses;
    }

    if (tokens.length > 0) {
      const [candidates, kpi] = await Promise.all([
        TransactionModel.find(query)
          .select("+phoneticKey")
          .sort({ bookNumber: 1, pageNumber: 1, createdAt: -1 })
          .limit(500)
          .exec(),
        this.getKpiSummary(),
      ]);

      const ranked = candidates
        .map((doc) => ({
          doc,
          score: scoreTransactionMatch(doc, searchRaw, tokens),
        }))
        .sort((a, b) => b.score - a.score)
        .slice(filters.skip, filters.skip + filters.limit)
        .map((entry) => toTransactionDTO(entry.doc));

      return {
        items: ranked,
        totalMatching: candidates.length,
        kpi,
      };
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
