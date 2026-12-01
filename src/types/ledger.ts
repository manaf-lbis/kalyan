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
