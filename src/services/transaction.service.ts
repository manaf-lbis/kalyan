import { AppError } from "@/lib/errors";
import type { ITransactionRepository } from "@/repositories/interfaces";
import type {
  TransactionInput,
  TransactionUpdateInput,
} from "@/lib/validation";
import type {
  DuplicateGroupDTO,
  LedgerKpiSummary,
  TransactionDTO,
  TransactionListResult,
  TransactionQueryFilters,
} from "@/types/ledger";

export class TransactionService {
  constructor(private readonly repo: ITransactionRepository) {}

  async listTransactions(
    filters: TransactionQueryFilters
  ): Promise<TransactionListResult> {
    return this.repo.findManyAndSummarize(filters);
  }

  async getSummary(): Promise<LedgerKpiSummary> {
    return this.repo.getKpiSummary();
  }

  async createTransaction(input: TransactionInput): Promise<TransactionDTO> {
    return this.repo.create(input);
  }

  async updateTransaction(
    id: string,
    input: TransactionUpdateInput
  ): Promise<TransactionDTO> {
    const updated = await this.repo.updateById(id, input);
    if (!updated) {
      throw new AppError("Transaction not found", 404);
    }
    return updated;
  }

  async deleteTransaction(id: string): Promise<void> {
    const deleted = await this.repo.deleteById(id);
    if (!deleted) {
      throw new AppError("Transaction not found", 404);
    }
  }

  async findDuplicates(): Promise<DuplicateGroupDTO[]> {
    return this.repo.findDuplicateGroups();
  }

  async softDeleteDuplicates(ids?: string[]): Promise<{ removedCount: number }> {
    if (ids && ids.length > 0) {
      return this.repo.softDeleteByIds(ids);
    }
    return this.repo.deduplicateActive();
  }
}
