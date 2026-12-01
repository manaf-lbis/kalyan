import type { ITransactionRepository } from "@/repositories/interfaces";
import type { TransactionDTO } from "@/types/ledger";

/**
 * Escapes CSV cells and neutralizes formula injection (=, +, -, @, \t, \r).
 */
function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  const escaped = formulaSafe.replace(/"/g, '""');
  return `"${escaped}"`;
}

export class ExportService {
  constructor(private readonly repo: ITransactionRepository) {}

  async exportAsJson(): Promise<string> {
    const records = await this.repo.findAllForExport();
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        totalRecords: records.length,
        transactions: records,
      },
      null,
      2
    );
  }

  async exportAsCsv(): Promise<string> {
    const records = await this.repo.findAllForExport();
    const headers = [
      "Book Number",
      "Page Number",
      "Name",
      "Address",
      "Amount (INR)",
      "Returned",
      "Returned Amount (INR)",
      "Remarks",
      "Created At",
    ];

    const rows = records.map((r: TransactionDTO) =>
      [
        escapeCsvCell(r.bookNumber),
        escapeCsvCell(r.pageNumber),
        escapeCsvCell(r.name),
        escapeCsvCell(r.address),
        escapeCsvCell(r.amount),
        escapeCsvCell(r.returned ? "Yes" : "No"),
        escapeCsvCell(r.returned ? r.returnedAmount : 0),
        escapeCsvCell(r.remarks),
        escapeCsvCell(r.createdAt),
      ].join(",")
    );

    return [headers.map(escapeCsvCell).join(","), ...rows].join("\r\n");
  }
}
