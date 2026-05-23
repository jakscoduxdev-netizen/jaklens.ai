export type DocStatus = 'uploaded' | 'queued' | 'processing' | 'extracted' | 'approved' | 'rejected';

export interface LineItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export interface ExtractedData {
  vendorName: string;
  taxId: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  subtotal: number;
  taxAmount: number;
  grandTotal: number;
  paymentTerms: string;
  lineItems: LineItem[];
}

export interface AuditLog {
  id: string;
  timestamp: string; // ISO string representation
  user: string;
  action: string;
  notes?: string;
}

export interface Document {
  id: string;
  fileName: string;
  fileSize: number; // in bytes
  vendor: string;
  amount: number;
  currency: string;
  status: DocStatus;
  createdAt: string; // ISO string representation
  confidenceScore?: number; // 0 to 100
  extractedData?: ExtractedData;
  auditLogs: AuditLog[];
  rawText?: string;       // Extracted text from text-based PDFs
  base64Image?: string;   // Base64 of image files or scanned PDFs for vision
  fileBase64?: string;    // Full base64 (web-mode fallback only)
  filePath?: string;      // Absolute path on disk (Electron) for lazy preview loading
  linkedTransactionId?: string; // Set once this invoice is added to a transaction (locked)
}

