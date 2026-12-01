import { MongooseBulkDraftRepository } from "@/repositories/bulk-draft.repository";
import { MongooseSettingsRepository } from "@/repositories/settings.repository";
import { MongooseTransactionRepository } from "@/repositories/transaction.repository";
import { BulkImportService } from "./bulk-import.service";
import { ExportService } from "./export.service";
import { TransactionService } from "./transaction.service";

const transactionRepository = new MongooseTransactionRepository();
const settingsRepository = new MongooseSettingsRepository();
const bulkDraftRepository = new MongooseBulkDraftRepository();

export const transactionService = new TransactionService(transactionRepository);
export const bulkImportService = new BulkImportService(transactionRepository);
export const exportService = new ExportService(transactionRepository);
export { bulkDraftRepository, settingsRepository };
