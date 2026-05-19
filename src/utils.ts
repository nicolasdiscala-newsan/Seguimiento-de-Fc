import { Invoice } from "./types";

// Generates initial realistic billing data for Newsan workspace simulation
export const INITIAL_INVOICES: Invoice[] = [
  {
    id: "inv-1001",
    invoiceNumber: "A-0001-00123456",
    provider: "Newsan S.A.",
    juridica: "30-50375108-2",
    date: "2026-05-01",
    dueDate: "2026-05-31",
    totalAmount: 1250000,
    currency: "ARS",
    documentType: "Factura",
    status: "Pendiente",
    oracleEbsSync: {
      synced: false,
      lastSyncDate: null,
      ebsStatus: "NO_EXISTE",
      ebsInvoiceId: null
    },
    notes: "Suministro de componentes electrónicos para planta Ushuaia."
  },
  {
    id: "inv-1002",
    invoiceNumber: "0002-00045632",
    provider: "Sistemas Integrados S.R.L.",
    juridica: "30-99988877-6",
    date: "2026-05-10",
    dueDate: "2026-06-10",
    totalAmount: 450000.50,
    currency: "ARS",
    documentType: "Factura",
    status: "Pendiente",
    oracleEbsSync: {
      synced: false,
      lastSyncDate: null,
      ebsStatus: "NO_EXISTE",
      ebsInvoiceId: null
    },
    notes: "Licencias mensuales de software de seguridad e infraestructura virtual."
  },
  {
    id: "inv-1003",
    invoiceNumber: "0005-00009871",
    provider: "Logística Express",
    juridica: "30-44455566-1",
    date: "2026-05-12",
    dueDate: "2026-05-22", // Highly critical
    totalAmount: 180000,
    currency: "ARS",
    documentType: "Factura",
    status: "Pendiente",
    oracleEbsSync: {
      synced: false,
      lastSyncDate: null,
      ebsStatus: "NO_EXISTE",
      ebsInvoiceId: null
    },
    notes: "Flete terrestre consolidado Buenos Aires a Río Grande."
  },
  {
    id: "inv-1004",
    invoiceNumber: "F-0012-00088231",
    provider: "Papelería Comercial",
    juridica: "30-22233344-5",
    date: "2026-04-14",
    dueDate: "2026-05-14", // Already overdue!
    totalAmount: 35000,
    currency: "ARS",
    documentType: "Factura",
    status: "Pendiente",
    oracleEbsSync: {
      synced: false,
      lastSyncDate: null,
      ebsStatus: "NO_EXISTE",
      ebsInvoiceId: null
    },
    notes: "Insumos de librería y papel para oficinas de administración central."
  },
  {
    id: "inv-1005",
    invoiceNumber: "CR-0021-00010041",
    provider: "Distribuidora Mayorista S.A.",
    juridica: "30-88877766-3",
    date: "2026-05-15",
    dueDate: "2026-06-15",
    totalAmount: 95000,
    currency: "ARS",
    documentType: "Nota de Crédito",
    status: "Pagada",
    oracleEbsSync: {
      synced: true,
      lastSyncDate: "2026-05-16T12:00:00Z",
      ebsStatus: "APROBADA",
      ebsInvoiceId: "EBS-99102",
      ebsDetails: "Fondo de crédito aprobado para compras de embalaje."
    },
    notes: "Descuento por devolución de pallets dañados en depósito."
  }
];

// Helper to format currency numbers to Argentinian/Global format
export const formatCurrency = (amount: number, currency: string = "ARS"): string => {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: currency,
    minimumFractionDigits: 2
  }).format(amount);
};

// Helper to calculate days outstanding or days until due
export const getDaysRemaining = (dueDateStr: string): { days: number; isOverdue: boolean; label: string } => {
  const due = new Date(dueDateStr);
  const now = new Date("2026-05-19"); // Consistent anchor date as provided by current local time metadata (May 19, 2026)
  
  // Reset hour components for perfect day comparison
  due.setHours(0,0,0,0);
  now.setHours(0,0,0,0);
  
  const diffTime = due.getTime() - now.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  
  if (diffDays < 0) {
    return {
      days: Math.abs(diffDays),
      isOverdue: true,
      label: `Vencida hace ${Math.abs(diffDays)} ${Math.abs(diffDays) === 1 ? 'día' : 'días'}`
    };
  } else if (diffDays === 0) {
    return {
      days: 0,
      isOverdue: false,
      label: "Vence hoy"
    };
  } else {
    return {
      days: diffDays,
      isOverdue: false,
      label: `Vence en ${diffDays} ${diffDays === 1 ? 'día' : 'días'}`
    };
  }
};
