import { z } from "zod";

export const MAX_BULK_RECORDS = 500;
export const MAX_BULK_BYTES = 512 * 1024; // 512 KB

export const TransactionInputSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1, "Name is required")
    .max(120, "Name must be 120 characters or fewer"),
  address: z
    .string()
    .trim()
    .max(200, "Address must be 200 characters or fewer")
    .default(""),
  amount: z.coerce
    .number()
    .finite("Amount must be a valid number")
    .min(0, "Amount cannot be negative")
    .max(100_000_000, "Amount exceeds maximum limit"),
  bookNumber: z.coerce
    .number()
    .int("Book number must be 1 or 2")
    .min(1, "Book number must be 1 or 2")
    .max(2, "Book number must be 1 or 2")
    .default(1),
  pageNumber: z.coerce
    .number()
    .int("Page number must be a whole integer")
    .min(1, "Page number must be at least 1")
    .max(100_000, "Page number exceeds maximum limit"),
  remarks: z
    .string()
    .trim()
    .max(300, "Remarks must be 300 characters or fewer")
    .default(""),
  returned: z.boolean().default(false),
  returnedAmount: z.coerce
    .number()
    .finite("Returned amount must be a valid number")
    .min(0, "Returned amount cannot be negative")
    .max(100_000_000, "Returned amount exceeds maximum limit")
    .default(0),
});

export type TransactionInput = z.infer<typeof TransactionInputSchema>;

export const TransactionUpdateSchema = z
  .strictObject({
    name: z.string().trim().min(1).max(120).optional(),
    address: z.string().trim().max(200).optional(),
    amount: z.coerce.number().finite().min(0).max(100_000_000).optional(),
    bookNumber: z.coerce.number().int().min(1).max(2).optional(),
    pageNumber: z.coerce.number().int().min(1).max(100_000).optional(),
    remarks: z.string().trim().max(300).optional(),
    returned: z.boolean().optional(),
    returnedAmount: z.coerce.number().finite().min(0).max(100_000_000).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

export type TransactionUpdateInput = z.infer<typeof TransactionUpdateSchema>;

/**
 * Used when staging pasted JSON where pageNumber may be omitted and filled
 * from the UI's Default Page Number override.
 */
export const BulkStagingItemSchema = z.strictObject({
  name: z.string().trim().min(1, "Name is required").max(120),
  address: z.string().trim().max(200).optional().default(""),
  amount: z.coerce.number().finite().min(0, "Amount >= 0").max(100_000_000),
  bookNumber: z.coerce.number().int().min(1).max(2).optional(),
  pageNumber: z.coerce.number().int().min(1).max(100_000).optional(),
  remarks: z.string().trim().max(300).optional().default(""),
  returned: z.boolean().optional().default(false),
  returnedAmount: z.coerce
    .number()
    .finite()
    .min(0)
    .max(100_000_000)
    .optional()
    .default(0),
});

export const BulkCommitPayloadSchema = z.strictObject({
  items: z
    .array(TransactionInputSchema)
    .min(1, "At least one record is required")
    .max(MAX_BULK_RECORDS, `Maximum ${MAX_BULK_RECORDS} records per request`),
});

export const BulkUndoPayloadSchema = z.strictObject({
  batchId: z.string().trim().min(8).max(64),
});

export const SearchQuerySchema = z.strictObject({
  q: z.string().trim().max(120).optional().default(""),
  bookNumber: z.coerce.number().int().min(1).max(2).optional(),
  pageNumber: z.coerce.number().int().min(1).max(100_000).optional(),
  returned: z.enum(["all", "true", "false"]).optional().default("all"),
  limit: z.coerce.number().int().min(1).max(200).optional().default(50),
  skip: z.coerce.number().int().min(0).max(100_000).optional().default(0),
});

export const PinVerifySchema = z.strictObject({
  pin: z.string().regex(/^\d{6}$/, "PIN must be exactly 6 digits"),
});

export const ThemePaletteEnum = z.enum([
  "monochrome",
  "emerald-kerala",
  "warm-terracotta",
  "midnight-oled",
]);

export const SettingsSchema = z.strictObject({
  theme: ThemePaletteEnum.default("emerald-kerala"),
  density: z.enum(["comfortable", "compact"]).default("comfortable"),
  currencyFormat: z.enum(["en-IN", "plain"]).default("en-IN"),
  returnedYesColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Must be a valid hex color")
    .default("#10b981"),
  returnedNoColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Must be a valid hex color")
    .default("#f59e0b"),
  showRemarks: z.boolean().default(true),
  showAddress: z.boolean().default(true),
});

export type LedgerSettings = z.infer<typeof SettingsSchema>;

export const DEFAULT_SETTINGS: LedgerSettings = {
  theme: "emerald-kerala",
  density: "comfortable",
  currencyFormat: "en-IN",
  returnedYesColor: "#10b981",
  returnedNoColor: "#f59e0b",
  showRemarks: true,
  showAddress: true,
};
