import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { fuzzyTokenSimilarity } from "@/lib/phonetic";
import { TransactionModel, type ITransaction } from "@/models/Transaction";
import type {
  TransactionInput,
  TransactionUpdateInput,
} from "@/lib/validation";
import type {
  BulkInsertResult,
  DuplicateGroupDTO,
  LedgerKpiSummary,
  TransactionDTO,
  TransactionListResult,
  TransactionQueryFilters,
} from "@/types/ledger";
import type { ITransactionRepository } from "./interfaces";

function bestFieldTokenSimilarity(
  queryToken: string,
  fieldText: string
): number {
  const words = fieldText
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  let best = 0;
  for (const w of words) {
    const sim = fuzzyTokenSimilarity(queryToken, w);
    if (sim > best) best = sim;
    if (best === 1) break;
  }
  return best;
}

function scoreTransactionMatch(
  doc: ITransaction,
  fullQuery: string,
  tokens: string[]
): { rawScore: number; matchScore: number; matchLabel: string } {
  const nameLower = doc.name.toLowerCase();
  const addrLower = (doc.address ?? "").toLowerCase();
  const remarksLower = (doc.remarks ?? "").toLowerCase();

  let score = 0;
  let isExactPhrase = false;

  // Full-phrase bonuses
  if (nameLower === fullQuery) {
    score += 150;
    isExactPhrase = true;
  } else if (nameLower.startsWith(fullQuery)) {
    score += 105;
    isExactPhrase = true;
  } else if (nameLower.includes(fullQuery)) {
    score += 75;
  }

  if (addrLower === fullQuery) {
    score += 125;
    isExactPhrase = true;
  } else if (addrLower.startsWith(fullQuery)) {
    score += 85;
  } else if (addrLower.includes(fullQuery)) {
    score += 60;
  }

  let matchedTokenCount = 0;
  let maxSingleSim = 0;

  for (const token of tokens) {
    const nameSim = bestFieldTokenSimilarity(token, nameLower);
    const addrSim = bestFieldTokenSimilarity(token, addrLower);
    const remarksSim = bestFieldTokenSimilarity(token, remarksLower);

    const bestSim = Math.max(nameSim, addrSim, remarksSim);
    if (bestSim > maxSingleSim) maxSingleSim = bestSim;
    if (bestSim >= 0.32) {
      matchedTokenCount++;
    }

    score += nameSim * 52;
    score += addrSim * 44;
    score += remarksSim * 22;

    if (/^\d+$/.test(token)) {
      if (doc.amount === Number(token)) {
        score += 45;
        matchedTokenCount++;
        maxSingleSim = Math.max(maxSingleSim, 0.95);
      } else if (String(doc.amount).includes(token)) {
        score += 20;
        matchedTokenCount++;
      }
    }
  }

  // Boost records that match all query tokens (vs. partial related matches)
  if (tokens.length > 1 && matchedTokenCount === tokens.length) {
    score += 45;
  }

  // Normalize to 1..100 confidence percentage
  const theoreticalMax = 150 + tokens.length * 52 + (tokens.length > 1 ? 45 : 0);
  const matchScore = Math.min(
    100,
    Math.max(15, Math.round((score / Math.max(80, theoreticalMax * 0.55)) * 100))
  );

  const matchLabel = isExactPhrase || matchScore >= 90
    ? "Exact"
    : maxSingleSim >= 0.75
      ? "Strong"
      : maxSingleSim >= 0.5
        ? "Fuzzy"
        : "Related";

  return { rawScore: score, matchScore, matchLabel };
}

function toTransactionDTO(
  doc: ITransaction,
  matchInfo?: { matchScore: number; matchLabel: string }
): TransactionDTO {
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
    ...(matchInfo
      ? {
          matchScore: matchInfo.matchScore,
          matchLabel: matchInfo.matchLabel,
        }
      : {}),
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

    const searchRaw = String(filters.q ?? "")
      .trim()
      .toLowerCase();
    const tokens = searchRaw
      .split(/[\s,;|/]+/)
      .map((t) => t.trim())
      .filter(Boolean);

    if (tokens.length > 0) {
      const [candidates, kpi] = await Promise.all([
        TransactionModel.find(query)
          .sort({ bookNumber: 1, pageNumber: 1, createdAt: -1, _id: 1 })
          .limit(1500)
          .exec(),
        this.getKpiSummary(),
      ]);

      const minThreshold = 6;
      const scored = candidates
        .map((doc) => ({
          doc,
          ...scoreTransactionMatch(doc, searchRaw, tokens),
        }))
        .filter((entry) => entry.rawScore >= minThreshold)
        .sort((a, b) => {
          const sortMode = filters.sort ?? "relevance";
          if (sortMode === "amount-desc") {
            return b.doc.amount - a.doc.amount;
          }
          if (sortMode === "amount-asc") {
            return a.doc.amount - b.doc.amount;
          }
          if (sortMode === "name-asc") {
            return a.doc.name.localeCompare(b.doc.name);
          }
          if (sortMode === "name-desc") {
            return b.doc.name.localeCompare(a.doc.name);
          }
          if (sortMode === "recent") {
            return b.doc.createdAt.getTime() - a.doc.createdAt.getTime();
          }
          if (sortMode === "page") {
            return (
              (a.doc.bookNumber ?? 1) - (b.doc.bookNumber ?? 1) ||
              a.doc.pageNumber - b.doc.pageNumber
            );
          }
          return (
            b.rawScore - a.rawScore ||
            (a.doc.bookNumber ?? 1) - (b.doc.bookNumber ?? 1) ||
            a.doc.pageNumber - b.doc.pageNumber ||
            String(a.doc._id).localeCompare(String(b.doc._id))
          );
        });

      const seenIds = new Set<string>();
      const seenEntries = new Set<string>();
      const uniqueScored = scored.filter((entry) => {
        const id = String(entry.doc._id);
        if (seenIds.has(id)) return false;
        seenIds.add(id);

        const entryKey = [
          (entry.doc.name ?? "").trim().toLowerCase(),
          (entry.doc.address ?? "").trim().toLowerCase(),
          entry.doc.amount,
          entry.doc.bookNumber ?? 1,
          entry.doc.pageNumber,
        ].join("|");
        if (seenEntries.has(entryKey)) return false;
        seenEntries.add(entryKey);

        return true;
      });

      const paginated = uniqueScored
        .slice(filters.skip, filters.skip + filters.limit)
        .map((entry) =>
          toTransactionDTO(entry.doc, {
            matchScore: entry.matchScore,
            matchLabel: entry.matchLabel,
          })
        );

      return {
        items: paginated,
        totalMatching: uniqueScored.length,
        kpi,
      };
    }

    const sortSpec: Record<string, 1 | -1> =
      filters.sort === "amount-desc"
        ? { amount: -1, _id: 1 }
        : filters.sort === "amount-asc"
          ? { amount: 1, _id: 1 }
          : filters.sort === "name-asc"
            ? { name: 1, _id: 1 }
            : filters.sort === "name-desc"
              ? { name: -1, _id: 1 }
              : filters.sort === "recent"
                ? { createdAt: -1, _id: 1 }
                : { bookNumber: 1, pageNumber: 1, createdAt: -1, _id: 1 };

    const [docs, kpi] = await Promise.all([
      TransactionModel.find(query)
        .sort(sortSpec)
        .limit(2000)
        .exec(),
      this.getKpiSummary(),
    ]);

    const seenIds = new Set<string>();
    const seenEntries = new Set<string>();
    const uniqueDocs = docs.filter((doc) => {
      const id = String(doc._id);
      if (seenIds.has(id)) return false;
      seenIds.add(id);

      const entryKey = [
        (doc.name ?? "").trim().toLowerCase(),
        (doc.address ?? "").trim().toLowerCase(),
        doc.amount,
        doc.bookNumber ?? 1,
        doc.pageNumber,
      ].join("|");
      if (seenEntries.has(entryKey)) return false;
      seenEntries.add(entryKey);

      return true;
    });

    const paginated = uniqueDocs
      .slice(filters.skip, filters.skip + filters.limit)
      .map((doc) => toTransactionDTO(doc));

    return {
      items: paginated,
      totalMatching: uniqueDocs.length,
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

    const existingDocs = await TransactionModel.find({
      isDeleted: mongoose.trusted({ $ne: true }),
    })
      .select("name address amount bookNumber pageNumber")
      .lean()
      .exec();

    const seenKeys = new Set<string>(
      existingDocs.map((d) =>
        [
          (d.name ?? "").trim().toLowerCase(),
          (d.address ?? "").trim().toLowerCase(),
          d.amount,
          d.bookNumber ?? 1,
          d.pageNumber,
        ].join("|")
      )
    );

    const uniqueItems = items.filter((item) => {
      const key = [
        item.name.trim().toLowerCase(),
        (item.address ?? "").trim().toLowerCase(),
        item.amount,
        item.bookNumber,
        item.pageNumber,
      ].join("|");
      if (seenKeys.has(key)) return false;
      seenKeys.add(key);
      return true;
    });

    if (uniqueItems.length === 0) {
      return {
        insertedCount: 0,
        batchId,
        totalAmount: 0,
      };
    }

    const docsToInsert = uniqueItems.map((item) => ({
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

    const totalAmount = uniqueItems.reduce((sum, item) => sum + item.amount, 0);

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

  async findDuplicateGroups(): Promise<DuplicateGroupDTO[]> {
    await connectToDatabase();
    const docs = await TransactionModel.find({
      isDeleted: mongoose.trusted({ $ne: true }),
    })
      .sort({ createdAt: 1, _id: 1 })
      .exec();

    const groupsMap = new Map<string, ITransaction[]>();
    for (const doc of docs) {
      const key = [
        (doc.name ?? "").trim().toLowerCase(),
        (doc.address ?? "").trim().toLowerCase(),
        doc.amount,
        doc.bookNumber ?? 1,
        doc.pageNumber,
      ].join("|");
      const list = groupsMap.get(key) ?? [];
      list.push(doc);
      groupsMap.set(key, list);
    }

    const result: DuplicateGroupDTO[] = [];
    for (const [groupKey, groupDocs] of groupsMap.entries()) {
      if (groupDocs.length > 1) {
        const items = groupDocs.map((d) => toTransactionDTO(d));
        // Keep the first (earliest), mark the rest (e.g. 2nd copy) for quick delete
        const suggestedDeleteIds = items.slice(1).map((item) => item.id);
        result.push({
          groupKey,
          items,
          suggestedDeleteIds,
        });
      }
    }

    return result;
  }

  async softDeleteByIds(ids: string[]): Promise<{ removedCount: number }> {
    const validIds = ids
      .filter((id) => mongoose.Types.ObjectId.isValid(id))
      .map((id) => new mongoose.Types.ObjectId(id));

    if (validIds.length === 0) {
      return { removedCount: 0 };
    }

    await connectToDatabase();
    const res = await TransactionModel.updateMany(
      {
        _id: mongoose.trusted({ $in: validIds }),
        isDeleted: mongoose.trusted({ $ne: true }),
      },
      { $set: { isDeleted: true, deletedAt: new Date() } }
    ).exec();

    return { removedCount: res.modifiedCount ?? 0 };
  }

  async deduplicateActive(): Promise<{ removedCount: number }> {
    await connectToDatabase();
    const docs = await TransactionModel.find({
      isDeleted: mongoose.trusted({ $ne: true }),
    })
      .sort({ createdAt: 1, _id: 1 })
      .select("_id name address amount bookNumber pageNumber")
      .lean()
      .exec();

    const seen = new Set<string>();
    const duplicateIds: mongoose.Types.ObjectId[] = [];

    for (const doc of docs) {
      const key = [
        (doc.name ?? "").trim().toLowerCase(),
        (doc.address ?? "").trim().toLowerCase(),
        doc.amount,
        doc.bookNumber ?? 1,
        doc.pageNumber,
      ].join("|");

      if (seen.has(key)) {
        duplicateIds.push(doc._id);
      } else {
        seen.add(key);
      }
    }

    if (duplicateIds.length === 0) {
      return { removedCount: 0 };
    }

    const res = await TransactionModel.updateMany(
      { _id: { $in: duplicateIds } },
      { $set: { isDeleted: true, deletedAt: new Date() } }
    ).exec();

    return { removedCount: res.modifiedCount ?? duplicateIds.length };
  }

  async findAllForExport(): Promise<TransactionDTO[]> {
    await connectToDatabase();
    const docs = await TransactionModel.find({
      isDeleted: mongoose.trusted({ $ne: true }),
    })
      .sort({ bookNumber: 1, pageNumber: 1, createdAt: 1 })
      .exec();
    return docs.map((doc) => toTransactionDTO(doc));
  }
}
