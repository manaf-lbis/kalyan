import type { SortOption } from "@/lib/validation";

export interface TransactionDTO {
  id: string;
  name: string;
  address: string;
  amount: number;
  bookNumber: number;
  pageNumber: number;
  remarks: string;
  returned: boolean;
  returnedAmount: number;
  matchScore?: number;
  matchLabel?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LedgerKpiSummary {
  totalReceivedAmount: number;
  totalCount: number;
  returnedAmount: number;
  returnedCount: number;
  pendingAmount: number;
  pendingCount: number;
}

export interface TransactionQueryFilters {
  q?: string;
  bookNumber?: number;
  pageNumber?: number;
  returned?: "all" | "true" | "false";
  sort?: SortOption;
  limit: number;
  skip: number;
}

export interface TransactionListResult {
  items: TransactionDTO[];
  totalMatching: number;
  kpi: LedgerKpiSummary;
}

export interface BulkInsertResult {
  insertedCount: number;
  batchId: string;
  totalAmount: number;
}

export interface DuplicateGroupDTO {
  groupKey: string;
  items: TransactionDTO[];
  suggestedDeleteIds: string[];
}
