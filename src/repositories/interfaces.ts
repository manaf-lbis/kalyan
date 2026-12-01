import type {
  BulkInsertResult,
  LedgerKpiSummary,
  TransactionDTO,
  TransactionListResult,
  TransactionQueryFilters,
} from "@/types/ledger";
import type {
  LedgerSettings,
  TransactionInput,
  TransactionUpdateInput,
} from "@/lib/validation";

export interface ITransactionRepository {
  findManyAndSummarize(
    filters: TransactionQueryFilters
  ): Promise<TransactionListResult>;
  getKpiSummary(): Promise<LedgerKpiSummary>;
  create(input: TransactionInput): Promise<TransactionDTO>;
  updateById(
    id: string,
    input: TransactionUpdateInput
  ): Promise<TransactionDTO | null>;
  deleteById(id: string): Promise<boolean>;
  bulkInsert(
    items: TransactionInput[],
    batchId: string
  ): Promise<BulkInsertResult>;
  deleteByBatchId(batchId: string): Promise<number>;
  findAllForExport(): Promise<TransactionDTO[]>;
}

export interface ISettingsRepository {
  getSettings(): Promise<LedgerSettings>;
  saveSettings(settings: LedgerSettings): Promise<LedgerSettings>;
}
