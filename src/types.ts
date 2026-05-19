export type InvoiceStatus = 'Pendiente' | 'Pagada' | 'Rechazada';

export type DocumentType = 'Factura' | 'Nota de Crédito' | 'Nota de Débito' | 'Recibo';

export interface OracleEbsSync {
  synced: boolean;
  lastSyncDate: string | null;
  ebsStatus: 'NO_EXISTE' | 'PENDIENTE_APROBACION' | 'APROBADA' | 'PAGADA' | 'RECHAZADA';
  ebsInvoiceId: string | null;
  ebsDetails?: string;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  provider: string; // Proveedor
  juridica: string; // Jurídica / CUIT / Identificación legal
  date: string; // Fecha de Emisión (YYYY-MM-DD)
  dueDate: string; // Fecha de Vencimiento (YYYY-MM-DD)
  totalAmount: number; // Importe Total
  currency: string; // Moneda: ARS, USD, etc.
  documentType: DocumentType;
  status: InvoiceStatus; // Estado local de seguimiento
  oracleEbsSync: OracleEbsSync;
  notes?: string;
  ocrConfidence?: number;
}

export interface OracleEbsMockRecord {
  invoiceNumber: string;
  provider: string;
  juridica: string;
  totalAmount: number;
  ebsStatus: 'NO_EXISTE' | 'PENDIENTE_APROBACION' | 'APROBADA' | 'PAGADA' | 'RECHAZADA';
  ebsInvoiceId: string;
  paymentDate?: string;
  lastUpdate: string;
}
