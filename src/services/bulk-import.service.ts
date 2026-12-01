import crypto from "node:crypto";
import { AppError } from "@/lib/errors";
import { MAX_BULK_RECORDS, type TransactionInput } from "@/lib/validation";
import type { ITransactionRepository } from "@/repositories/interfaces";
import type { BulkInsertResult } from "@/types/ledger";

export class BulkImportService {
  constructor(private readonly repo: ITransactionRepository) {}

  async importBatch(items: TransactionInput[]): Promise<BulkInsertResult> {
    if (items.length === 0) {
      throw new AppError("Batch cannot be empty", 400);
    }
    if (items.length > MAX_BULK_RECORDS) {
      throw new AppError(
        `Batch exceeds maximum limit of ${MAX_BULK_RECORDS} records`,
        413
      );
    }

    const batchId = crypto.randomUUID();
    return this.repo.bulkInsert(items, batchId);
  }

  async undoBatch(batchId: string): Promise<{ deletedCount: number }> {
    const deletedCount = await this.repo.deleteByBatchId(batchId);
    if (deletedCount === 0) {
      throw new AppError(
        "No records found for this batch (already undone or expired)",
        404
      );
    }
    return { deletedCount };
  }
}
