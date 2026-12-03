import type {
  BulkInsertResult,
  DuplicateGroupDTO,
  LedgerKpiSummary,
  TransactionDTO,
  TransactionListResult,
  TransactionQueryFilters,
} from "@/types/ledger";
import type {
  BulkDraftItemDTO,
  BulkDraftPatchInput,
  BulkDraftReplaceInput,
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
  findDuplicateGroups(): Promise<DuplicateGroupDTO[]>;
  softDeleteByIds(ids: string[]): Promise<{ removedCount: number }>;
  deduplicateActive(): Promise<{ removedCount: number }>;
  findAllForExport(): Promise<TransactionDTO[]>;
}

export interface ISettingsRepository {
  getSettings(): Promise<LedgerSettings>;
  saveSettings(settings: LedgerSettings): Promise<LedgerSettings>;
}

export interface BulkDraftDTO {
  defaultBook: "1" | "2";
  defaultPage: string;
  items: BulkDraftItemDTO[];
  updatedAt: string | null;
}

export interface IBulkDraftRepository {
  getDraft(): Promise<BulkDraftDTO>;
  replaceDraft(input: BulkDraftReplaceInput): Promise<BulkDraftDTO>;
  patchDraft(input: BulkDraftPatchInput): Promise<{ updatedAt: string }>;
  clearDraft(): Promise<void>;
}
