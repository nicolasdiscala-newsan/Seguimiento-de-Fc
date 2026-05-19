import React, { useState, useEffect, useRef } from "react";
import { 
  FileText, 
  Upload, 
  Search, 
  Filter, 
  RefreshCw, 
  AlertTriangle, 
  CheckCircle2, 
  XCircle, 
  Clock, 
  Plus, 
  Trash2, 
  SlidersHorizontal, 
  Bell, 
  Sparkles, 
  HelpCircle, 
  Check, 
  Edit3, 
  ArrowUpRight, 
  Info, 
  Mail,
  Loader2
} from "lucide-react";
import { Invoice, InvoiceStatus, DocumentType } from "./types";
import { INITIAL_INVOICES, formatCurrency, getDaysRemaining } from "./utils";
import OracleEbsGuide from "./components/OracleEbsGuide";

export default function App() {
  // Invoices List State - initialized with rich corporate dataset and stored in localStorage
  const [invoices, setInvoices] = useState<Invoice[]>(() => {
    const saved = localStorage.getItem("newsan_invoices");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error("Error al leer facturas de localStorage, restaurando por defecto");
      }
    }
    return INITIAL_INVOICES;
  });

  // Persist state changes
  useEffect(() => {
    localStorage.setItem("newsan_invoices", JSON.stringify(invoices));
  }, [invoices]);

  // UI Filters State
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [docTypeFilter, setDocTypeFilter] = useState<string>("All");
  const [ebsFilter, setEbsFilter] = useState<string>("All");
  const [sortBy, setSortBy] = useState<"date" | "amount" | "dueDate">("dueDate");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");

  // File Uploading & IA Processing State
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [extractedInvoice, setExtractedInvoice] = useState<Partial<Invoice> | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Gemini Personal API Key configuration stored in local browser storage
  const [personalApiKey, setPersonalApiKey] = useState<string>(() => {
    return localStorage.getItem("newsan_gemini_api_key") || "";
  });
  const [showApiKeyConfig, setShowApiKeyConfig] = useState<boolean>(false);

  // Reminders Logging State
  const [reminderLogs, setReminderLogs] = useState<any[]>([]);
  const [activeReminderInvoice, setActiveReminderInvoice] = useState<Invoice | null>(null);
  const [reminderEmail, setReminderEmail] = useState("finanzas_ap@newsan.com.ar");
  const [reminderSuccess, setReminderSuccess] = useState<string | null>(null);

  // Manual Add Form State (optional/failsafe if user wants to tweak parsed data)
  const [isEditingParsed, setIsEditingParsed] = useState(false);

  // Oracle EBS general Syncing animation
  const [isSyncingEbs, setIsSyncingEbs] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);

  // Quick Stats Calculation (anchored on '2026-05-19')
  const totalInvoices = invoices.length;
  const pendingInvoices = invoices.filter(i => i.status === "Pendiente");
  const paidInvoices = invoices.filter(i => i.status === "Pagada");
  const rejectedInvoices = invoices.filter(i => i.status === "Rechazada");

  const totalPendingAmount = pendingInvoices.reduce((acc, curr) => acc + curr.totalAmount, 0);
  const totalPaidAmount = paidInvoices.reduce((acc, curr) => acc + curr.totalAmount, 0);

  // Count invoices that are due soon (next 7 days) or already overdue
  const overdueOrCriticalCount = pendingInvoices.filter(i => {
    const { days, isOverdue } = getDaysRemaining(i.dueDate);
    return isOverdue || days <= 7;
  }).length;

  // Notification lists for reminder system logs
  useEffect(() => {
    fetchReminderLogs();
  }, []);

  const fetchReminderLogs = async () => {
    try {
      const response = await fetch("/api/reminders/logs");
      const data = await response.json();
      if (data.logs) {
        setReminderLogs(data.logs);
      }
    } catch (e) {
      console.error("Error obteniendo logs de recordatorios", e);
    }
  };

  // Drag and drop event handlers
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    setUploadError(null);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      await processFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    if (e.target.files && e.target.files[0]) {
      await processFile(e.target.files[0]);
    }
  };

  const convertToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        const resultStr = reader.result as string;
        // Split off the metadata prefix (e.g., data:application/pdf;base64,)
        const base64Content = resultStr.split(",")[1];
        resolve(base64Content);
      };
      reader.onerror = (error) => reject(error);
    });
  };

  const processFile = async (file: File) => {
    setIsUploading(true);
    setUploadError(null);
    setExtractedInvoice(null);

    try {
      const base64Content = await convertToBase64(file);
      
      const response = await fetch("/api/process-invoice", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-gemini-api-key": personalApiKey
        },
        body: JSON.stringify({
          base64: base64Content,
          mimeType: file.type || "application/pdf",
          fileName: file.name,
          customApiKey: personalApiKey
        })
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || "No se pudo extraer información médica de la factura.");
      }

      const data = await response.json();
      if (data.success && data.data) {
        setExtractedInvoice({
          invoiceNumber: data.data.invoiceNumber || "",
          provider: data.data.provider || "",
          juridica: data.data.juridica || "",
          date: data.data.date || new Date().toISOString().split("T")[0],
          dueDate: data.data.dueDate || new Date().toISOString().split("T")[0],
          totalAmount: Number(data.data.totalAmount) || 0,
          currency: data.data.currency || "ARS",
          documentType: (data.data.documentType as DocumentType) || "Factura",
          status: "Pendiente" as InvoiceStatus,
          notes: data.data.notes || `Procesado mediante IA: ${file.name}`,
          oracleEbsSync: {
            synced: false,
            lastSyncDate: null,
            ebsStatus: "NO_EXISTE",
            ebsInvoiceId: null
          }
        });
        setIsEditingParsed(true); // Open configuration slider/modal
      } else {
        throw new Error("No se obtuvieron datos interpretados de la factura.");
      }
    } catch (err: any) {
      console.error(err);
      setUploadError(err.message || "Error al procesar el archivo. Intente nuevamente.");
    } finally {
      setIsUploading(false);
    }
  };

  // Safe manual override or approval of the AI Extracted invoice
  const handleSaveExtractedInvoice = () => {
    if (!extractedInvoice) return;

    // Direct input validation
    if (!extractedInvoice.invoiceNumber || !extractedInvoice.provider || !extractedInvoice.totalAmount) {
      setUploadError("Por favor complete los campos obligatorios del emisor.");
      return;
    }

    const finalInvoice: Invoice = {
      id: "inv-" + Date.now(),
      invoiceNumber: extractedInvoice.invoiceNumber || "F-NUEVA-" + Math.floor(Math.random() * 1000),
      provider: extractedInvoice.provider || "Nuevo Proveedor S.A.",
      juridica: extractedInvoice.juridica || "30-00000000-0",
      date: extractedInvoice.date || new Date().toISOString().split("T")[0],
      dueDate: extractedInvoice.dueDate || new Date().toISOString().split("T")[0],
      totalAmount: Number(extractedInvoice.totalAmount) || 0,
      currency: extractedInvoice.currency || "ARS",
      documentType: (extractedInvoice.documentType as DocumentType) || "Factura",
      status: (extractedInvoice.status as InvoiceStatus) || "Pendiente",
      notes: extractedInvoice.notes || "Cargada por panel inteligente.",
      oracleEbsSync: extractedInvoice.oracleEbsSync || {
        synced: false,
        lastSyncDate: null,
        ebsStatus: "NO_EXISTE",
        ebsInvoiceId: null
      }
    };

    setInvoices(prev => [finalInvoice, ...prev]);
    setExtractedInvoice(null);
    setIsEditingParsed(false);
    
    // Auto Trigger Oracle EBS local evaluation on insert!
    triggerEbsSyncWithList([finalInvoice, ...invoices]);
  };

  // Oracle EBS batch Synchronization handler
  const triggerEbsSync = async () => {
    setIsSyncingEbs(true);
    setSyncFeedback(null);
    try {
      const response = await fetch("/api/oracle-ebs/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invoices })
      });

      if (!response.ok) throw new Error("Error en el servidor de base de datos Oracle EBS.");

      const data = await response.json();
      if (data.success && data.syncedInvoices) {
        setInvoices(data.syncedInvoices);
        setSyncFeedback(`Sincronización finalizada. Se procesaron ${invoices.length} relaciones en Oracle ERP.`);
        setTimeout(() => setSyncFeedback(null), 6000);
      }
    } catch (e: any) {
      console.error(e);
      setSyncFeedback(`Fallo de conexión: ${e.message}`);
    } finally {
      setIsSyncingEbs(false);
    }
  };

  // Silent automatic sync when a new invoice is loaded
  const triggerEbsSyncWithList = async (currentList: Invoice[]) => {
    try {
      const response = await fetch("/api/oracle-ebs/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invoices: currentList })
      });
      const data = await response.json();
      if (data.success && data.syncedInvoices) {
        setInvoices(data.syncedInvoices);
      }
    } catch (e) {
      console.error("Error silently syncing EBS with active values", e);
    }
  };

  // Change Local action status manually
  const updateInvoiceStatus = (id: string, newStatus: InvoiceStatus) => {
    setInvoices(prev => prev.map(inv => {
      if (inv.id === id) {
        return { ...inv, status: newStatus };
      }
      return inv;
    }));
  };

  // Delete invoice
  const deleteInvoice = (id: string) => {
    if (confirm("¿Está seguro que desea eliminar este comprobante de su tablero local?")) {
      setInvoices(prev => prev.filter(inv => inv.id !== id));
    }
  };

  // Send interactive Reminder Alert (Emails)
  const handleOpenReminderModal = (invoice: Invoice) => {
    setActiveReminderInvoice(invoice);
    setReminderEmail(invoice.provider === "Newsan S.A." ? "nicolas.discala@newsan.com.ar" : "finanzas_ap@newsan.com.ar");
    setReminderSuccess(null);
  };

  const handleSendReminderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeReminderInvoice) return;

    try {
      const response = await fetch("/api/reminders/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invoiceId: activeReminderInvoice.id,
          invoiceNumber: activeReminderInvoice.invoiceNumber,
          provider: activeReminderInvoice.provider,
          dueDate: activeReminderInvoice.dueDate,
          recipientEmail: reminderEmail
        })
      });

      const data = await response.json();
      if (data.success) {
        setReminderSuccess(data.message);
        fetchReminderLogs();
        setTimeout(() => {
          setActiveReminderInvoice(null);
          setReminderSuccess(null);
        }, 3000);
      }
    } catch (err) {
      console.error("Error enviando recordatorio", err);
    }
  };

  // Filter & Search & Sort logic
  const filteredInvoices = invoices.filter(inv => {
    const matchesSearch = 
      inv.provider.toLowerCase().includes(searchQuery.toLowerCase()) ||
      inv.invoiceNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      inv.juridica.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (inv.notes && inv.notes.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesStatus = statusFilter === "All" || inv.status === statusFilter;
    const matchesDocType = docTypeFilter === "All" || inv.documentType === docTypeFilter;
    
    let matchesEbs = true;
    if (ebsFilter !== "All") {
      if (ebsFilter === "Synced") {
        matchesEbs = inv.oracleEbsSync.synced && inv.oracleEbsSync.ebsStatus !== "NO_EXISTE";
      } else if (ebsFilter === "PendingApprove") {
        matchesEbs = inv.oracleEbsSync.ebsStatus === "PENDIENTE_APROBACION" || inv.oracleEbsSync.ebsStatus === "APROBADA";
      } else if (ebsFilter === "PaidEbs") {
        matchesEbs = inv.oracleEbsSync.ebsStatus === "PAGADA";
      } else if (ebsFilter === "NotFound") {
        matchesEbs = inv.oracleEbsSync.ebsStatus === "NO_EXISTE";
      }
    }

    return matchesSearch && matchesStatus && matchesDocType && matchesEbs;
  });

  // Sorting
  const sortedInvoices = [...filteredInvoices].sort((a, b) => {
    let factor = sortOrder === "asc" ? 1 : -1;
    if (sortBy === "date") {
      return (new Date(a.date).getTime() - new Date(b.date).getTime()) * factor;
    } else if (sortBy === "dueDate") {
      return (new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()) * factor;
    } else if (sortBy === "amount") {
      return (a.totalAmount - b.totalAmount) * factor;
    }
    return 0;
  });

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-16 antialiased" id="main-applet-root">
      
      {/* Premium Header Container styled with Newsan Corporate Touch */}
      <header className="sticky top-0 z-40 bg-slate-950 text-white border-b border-slate-800 shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
            
            {/* Logo and Brand */}
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 bg-red-600 rounded-xl flex items-center justify-center font-black text-xl tracking-tighter text-white shadow-inner">
                N
              </div>
              <div className="text-left">
                <div className="flex items-center gap-2">
                  <h1 className="text-lg font-bold tracking-tight">Newsan Invoice Hub</h1>
                  <span className="text-[10px] bg-red-500/10 text-red-400 border border-red-500/20 px-2 py-0.5 rounded font-semibold font-mono">
                    AP R12
                  </span>
                </div>
                <p className="text-xs text-slate-400">Plataforma integrada de lectura inteligente de facturas y control EBS</p>
              </div>
            </div>

            {/* Quick action buttons header */}
            <div className="flex items-center gap-3 self-end md:self-auto">
              <span className="text-xs text-slate-400 font-mono hidden lg:inline">
                Anclaje Contable: <span className="text-slate-200">2026-05-19</span>
              </span>

              <button
                onClick={triggerEbsSync}
                disabled={isSyncingEbs}
                className="flex items-center gap-2 px-4 py-2 border border-slate-700 hover:border-slate-600 rounded-xl text-xs font-semibold bg-slate-900 text-slate-200 hover:text-white transition-all shadow-sm active:scale-95 disabled:opacity-60 cursor-pointer"
                id="btn-trigger-ebs-global"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isSyncingEbs ? "animate-spin text-red-500" : "text-red-400"}`} />
                {isSyncingEbs ? "Cruzando datos EBS..." : "Sincronizar Oracle EBS"}
              </button>
            </div>

          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* ==========================================
            UPPER COLUMN: METRICS & VISUAL DASHBOARD (12 Cols)
            ========================================== */}
        <section className="col-span-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" id="stats-dashboard-grid">
          
          {/* Card 1: Total Pendientes */}
          <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm text-left flex items-start justify-between min-h-[120px] transition-all hover:shadow-md">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Total Pendiente Pago</p>
              <h3 className="text-2xl font-black text-slate-900 mt-2 font-mono">
                {formatCurrency(totalPendingAmount)}
              </h3>
              <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-amber-500 inline-block"></span>
                {pendingInvoices.length} {pendingInvoices.length === 1 ? 'comprobante pendiente' : 'comprobantes pendientes'}
              </p>
            </div>
            <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
              <Clock className="h-5 w-5" />
            </div>
          </div>

          {/* Card 2: Total Pagadas */}
          <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm text-left flex items-start justify-between min-h-[120px] transition-all hover:shadow-md">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Conciliado o Pagado</p>
              <h3 className="text-2xl font-black text-emerald-700 mt-2 font-mono">
                {formatCurrency(totalPaidAmount)}
              </h3>
              <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-500 inline-block"></span>
                {paidInvoices.length} en estado Pagada
              </p>
            </div>
            <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </div>

          {/* Card 3: Critical Danger Soon Due */}
          <div className={`p-5 rounded-2xl border shadow-sm text-left flex items-start justify-between min-h-[120px] transition-all ${
            overdueOrCriticalCount > 0 
              ? "bg-rose-50/70 border-rose-100 text-rose-950" 
              : "bg-white border-slate-100"
          }`}>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Alertas de Vencimiento</p>
              <h3 className={`text-2xl font-black mt-2 font-mono ${overdueOrCriticalCount > 0 ? 'text-rose-700' : 'text-slate-900'}`}>
                {overdueOrCriticalCount}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                {overdueOrCriticalCount > 0 
                  ? "Vencidos o vencen en menos de 7 días" 
                  : "Al día: sin alertas críticas"
                }
              </p>
            </div>
            <div className={`p-3 rounded-xl ${overdueOrCriticalCount > 0 ? 'bg-rose-100 text-rose-700 animate-bounce' : 'bg-slate-50 text-slate-400'}`}>
              <AlertTriangle className="h-5 w-5" />
            </div>
          </div>

          {/* Card 4: ERP Synergy Link Status */}
          <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm text-left flex items-start justify-between min-h-[120px] transition-all hover:shadow-md">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Sincronización EBS</p>
              <h3 className="text-2xl font-black text-indigo-900 mt-2 font-mono">
                {invoices.filter(i => i.oracleEbsSync.synced && i.oracleEbsSync.ebsStatus !== "NO_EXISTE").length} <span className="text-sm font-normal text-slate-400">/ {totalInvoices}</span>
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Conciliados con Oracle AP_INVOICES_ALL
              </p>
            </div>
            <div className="p-3 bg-indigo-50 text-indigo-600 rounded-xl">
              <SlidersHorizontal className="h-5 w-5" />
            </div>
          </div>

        </section>

        {/* Sync Success Feedback alert banner */}
        {syncFeedback && (
          <div className={`col-span-12 p-4 rounded-xl border flex items-center justify-between text-sm transition-all text-left ${
            syncFeedback.includes("Fallo") 
              ? "bg-rose-50 border-rose-200 text-rose-900" 
              : "bg-emerald-50 border-emerald-200 text-emerald-900"
          }`}>
            <div className="flex items-center gap-2">
              {syncFeedback.includes("Fallo") ? <XCircle className="h-4 w-4 text-rose-600 shrink-0" /> : <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />}
              <span>{syncFeedback}</span>
            </div>
            <button onClick={() => setSyncFeedback(null)} className="text-slate-400 hover:text-slate-700 text-xs font-semibold px-2 cursor-pointer">Cerrar</button>
          </div>
        )}

        {/* ==========================================
            LEFT COLUMN: SMART UPLOAD AREA (4 Cols)
            ========================================== */}
        <section className="col-span-12 lg:col-span-4 flex flex-col gap-6" id="upload-stage-pane">
          
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 text-left">
            <h3 className="font-bold text-slate-900 text-base mb-1 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-red-600" />
              Extractor Inteligente
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Arrastra o selecciona tus archivos PDF de facturas, notas de crédito, recibos, etc. Nuestra IA de Gemini interpretará importes, emisor y fechas al instante.
            </p>

            {/* Gemini Personal API Key Configuration Widget */}
            <div className="mb-4 bg-slate-50 hover:bg-slate-100/75 transition-all rounded-xl p-3.5 border border-slate-200">
              <div 
                className="flex items-center justify-between cursor-pointer select-none" 
                onClick={() => setShowApiKeyConfig(!showApiKeyConfig)}
              >
                <div className="flex items-center gap-2">
                  <span className="p-1 px-1.5 bg-red-100 text-red-700 rounded-md text-[10px] font-bold">GEMINI</span>
                  <span className="text-xs font-bold text-slate-700">Clave de API de Gemini</span>
                </div>
                {personalApiKey ? (
                  <span className="inline-flex items-center gap-1.5 text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2.5 py-0.5 rounded-full shadow-xs">
                    <span className="h-1.5 w-1.5 bg-emerald-600 rounded-full animate-pulse"></span>
                    Clave Activa
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-[10px] bg-amber-100 text-amber-800 font-bold px-2.5 py-0.5 rounded-full shadow-xs">
                    <span className="h-1.5 w-1.5 bg-amber-500 rounded-full"></span>
                    Usando Demo
                  </span>
                )}
              </div>
              
              {showApiKeyConfig && (
                <div className="mt-3 pt-3 border-t border-slate-200/60 space-y-2.5">
                  <p className="text-[11px] text-slate-500 leading-normal">
                    Pega tu clave de API Gemini (creada con tu correo personal). Se almacenará localmente en tu navegador de forma segura.
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      placeholder="AIzaSy..."
                      value={personalApiKey}
                      onChange={(e) => {
                        const val = e.target.value.trim();
                        setPersonalApiKey(val);
                        localStorage.setItem("newsan_gemini_api_key", val);
                      }}
                      className="flex-1 bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-700 font-mono outline-none focus:border-red-600 transition-all shadow-sm"
                    />
                    {personalApiKey && (
                      <button
                        onClick={() => {
                          setPersonalApiKey("");
                          localStorage.removeItem("newsan_gemini_api_key");
                        }}
                        className="px-2.5 py-1.5 bg-slate-200 hover:bg-slate-300 rounded-xl text-xs font-semibold text-slate-700 transition cursor-pointer"
                        title="Borrar Clave"
                      >
                        Demo
                      </button>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-[10px]">
                    <a 
                      href="https://aistudio.google.com/" 
                      target="_blank" 
                      rel="noopener noreferrer" 
                      className="text-red-600 hover:underline font-medium hover:text-red-700"
                    >
                      Crear clave en Google AI Studio ↗
                    </a>
                    <span className="text-slate-400 font-medium">Bypass Corporativo</span>
                  </div>
                </div>
              )}
            </div>

            {/* Drag & Drop Main Zone */}
            <div 
              onDragEnter={handleDrag}
              onDragOver={handleDrag}
              onDragLeave={handleDrag}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all ${
                dragActive 
                  ? "border-red-600 bg-red-50/40" 
                  : "border-slate-200 hover:border-slate-300 bg-slate-50/50 hover:bg-slate-50"
              }`}
              id="drag-file-uploader-box"
            >
              <input 
                ref={fileInputRef}
                type="file" 
                className="hidden" 
                onChange={handleFileInput}
                accept=".pdf,image/*"
              />

              {isUploading ? (
                <div className="flex flex-col items-center justify-center gap-3 py-4">
                  <Loader2 className="h-10 w-10 text-red-600 animate-spin" />
                  <div>
                    <p className="text-sm font-bold text-slate-800">Procesando con IA de Gemini...</p>
                    <p className="text-[11px] text-slate-500 mt-1">Leyendo textos y extrayendo metadatos fiscales</p>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center gap-3">
                  <div className="p-3 bg-red-50 text-red-600 rounded-full">
                    <Upload className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-800">Cargar factura o nota de crédito</p>
                    <p className="text-xs text-slate-400 mt-1">Soporta PDF o imágenes de comprobantes</p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[10px] bg-slate-100 px-2 py-1 rounded text-slate-600 font-medium mt-1">
                    Haga click o arrastre aquí
                  </span>
                </div>
              )}
            </div>

            {uploadError && (
              <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-100 text-rose-800 text-xs flex gap-2">
                <AlertTriangle className="h-4 w-4 text-rose-500 shrink-0 mt-0.5" />
                <div>
                  <strong className="font-semibold block">Error de lectura:</strong>
                  {uploadError}
                </div>
              </div>
            )}

            {/* Quick Helper Tips */}
            <div className="mt-5 pt-4 border-t border-slate-100 flex gap-2.5 text-slate-500 text-xs leading-relaxed">
              <Info className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-medium text-slate-800 block">Demostración Rápida:</span>
                Si no cuenta con una API KEY de Gemini cargada, la app generará datos aleatorios realistas inteligentes simulando el resultado.
              </div>
            </div>
          </div>

          {/* Quick Filter Box Shortcuts */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 text-left">
            <h3 className="font-bold text-slate-900 text-sm mb-3 flex items-center gap-2">
              <Filter className="h-4 w-4 text-slate-500" />
              Filtros Avanzados
            </h3>

            <div className="space-y-4">
              {/* Filter 1: Local Follow-up Status */}
              <div>
                <label className="text-xs font-semibold text-slate-500 block mb-1.5">Estado Local de Seguimiento</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {["All", "Pendiente", "Pagada", "Rechazada"].map((st) => (
                    <button
                      key={st}
                      onClick={() => setStatusFilter(st)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border text-center transition-all cursor-pointer ${
                        statusFilter === st 
                          ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                          : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      {st === "All" ? "Todos los estados" : st}
                    </button>
                  ))}
                </div>
              </div>

              {/* Filter 2: Document Type */}
              <div>
                <label className="text-xs font-semibold text-slate-500 block mb-1.5">Tipo de Comprobante</label>
                <select
                  value={docTypeFilter}
                  onChange={(e) => setDocTypeFilter(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-700 outline-none focus:border-red-600 focus:bg-white transition-all"
                >
                  <option value="All">Todos los tipos</option>
                  <option value="Factura">Factura</option>
                  <option value="Nota de Crédito">Nota de Crédito</option>
                  <option value="Nota de Débito">Nota de Débito</option>
                  <option value="Recibo">Recibo</option>
                </select>
              </div>

              {/* Filter 3: EBS Cross-reference status */}
              <div>
                <label className="text-xs font-semibold text-slate-500 block mb-1.5">Estado Cruzado en Oracle EBS</label>
                <select
                  value={ebsFilter}
                  onChange={(e) => setEbsFilter(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-700 outline-none focus:border-red-600 focus:bg-white transition-all"
                >
                  <option value="All">Todos los registros ERP</option>
                  <option value="Synced">Vinculados con EBS</option>
                  <option value="PendingApprove">Pendientes de Aprobación en ERP</option>
                  <option value="PaidEbs">Pagados en ERP</option>
                  <option value="NotFound">Sin correspondencia en ERP</option>
                </select>
              </div>

              {/* Reset Filters action */}
              <button
                onClick={() => {
                  setSearchQuery("");
                  setStatusFilter("All");
                  setDocTypeFilter("All");
                  setEbsFilter("All");
                }}
                className="w-full py-2 border border-slate-200 hover:bg-slate-50 rounded-xl text-xs font-semibold text-slate-600 transition-colors cursor-pointer"
              >
                Limpiar todos los filtros
              </button>
            </div>
          </div>
          
        </section>

        {/* ==========================================
            RIGHT COLUMN: ACTIVE INVOICES LIST & TABLE (8 Cols)
            ========================================== */}
        <section className="col-span-12 lg:col-span-8 flex flex-col gap-6" id="table-billing-pane">
          
          {/* Main List Management Panel */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden text-left">
            
            {/* Table Header controls */}
            <div className="p-6 border-b border-slate-100">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h3 className="font-bold text-slate-900 text-lg">Historial y Flujo de Facturas</h3>
                  <p className="text-xs text-slate-500">
                    Sincronizado de forma bidireccional con registros AP contables. Mostrando {sortedInvoices.length} de {invoices.length} comprobantes cargados.
                  </p>
                </div>

                <div className="flex items-center gap-2 self-stretch sm:self-auto">
                  <div className="relative flex-1 sm:w-60">
                    <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Buscar por proveedor, Nº, notas..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-4 py-2 text-xs outline-none focus:border-red-600 focus:bg-white transition-all"
                      id="input-global-search"
                    />
                  </div>
                </div>
              </div>

              {/* Fine tuning sorter tools */}
              <div className="flex flex-wrap items-center gap-3 mt-4 pt-4 border-t border-slate-50">
                <span className="text-xs font-semibold text-slate-500">Ordenar por:</span>
                
                <div className="flex gap-1">
                  <button
                    onClick={() => { setSortBy("dueDate"); setSortOrder(prev => prev === "asc" ? "desc" : "asc"); }}
                    className={`px-3 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer flex items-center gap-1 ${
                      sortBy === "dueDate" ? "bg-red-50 text-red-700 border border-red-100" : "bg-white text-slate-600 border border-slate-200"
                    }`}
                  >
                    Vencimiento {sortBy === "dueDate" && (sortOrder === "asc" ? "↑" : "↓")}
                  </button>
                  <button
                    onClick={() => { setSortBy("amount"); setSortOrder(prev => prev === "asc" ? "desc" : "asc"); }}
                    className={`px-3 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer flex items-center gap-1 ${
                      sortBy === "amount" ? "bg-red-50 text-red-700 border border-red-100" : "bg-white text-slate-600 border border-slate-200"
                    }`}
                  >
                    Importe Total {sortBy === "amount" && (sortOrder === "asc" ? "↑" : "↓")}
                  </button>
                  <button
                    onClick={() => { setSortBy("date"); setSortOrder(prev => prev === "asc" ? "desc" : "asc"); }}
                    className={`px-3 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer flex items-center gap-1 ${
                      sortBy === "date" ? "bg-red-50 text-red-700 border border-red-100" : "bg-white text-slate-600 border border-slate-200"
                    }`}
                  >
                    Fecha Emisión {sortBy === "date" && (sortOrder === "asc" ? "↑" : "↓")}
                  </button>
                </div>
              </div>

            </div>

            {/* List Body */}
            {sortedInvoices.length === 0 ? (
              <div className="p-12 text-center flex flex-col items-center justify-center gap-4">
                <div className="p-4 bg-slate-50 text-slate-400 rounded-full">
                  <FileText className="h-8 w-8" />
                </div>
                <div>
                  <h4 className="font-bold text-slate-800 text-sm">No se encontraron facturas</h4>
                  <p className="text-xs text-slate-500 mt-1 max-w-md">
                    Prueba cambiando los criterios de filtros en la izquierda o usa la zona de arriba para arrastrar un PDF real desde tu ordenador.
                  </p>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {sortedInvoices.map((inv) => {
                  const daysMeta = getDaysRemaining(inv.dueDate);
                  return (
                    <div 
                      key={inv.id} 
                      className={`p-6 transition-all hover:bg-slate-50/70 relative ${
                        daysMeta.isOverdue && inv.status === "Pendiente" 
                        ? "bg-rose-50/20 border-l-4 border-l-rose-500" 
                        : "border-l-4 border-l-transparent"
                      }`}
                      id={`invoice-item-${inv.id}`}
                    >
                      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                        
                        {/* 1. Main visual data */}
                        <div className="flex-1">
                          <div className="flex items-center flex-wrap gap-2 text-xs">
                            <span className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${
                              inv.documentType === "Nota de Crédito" 
                                ? "bg-cyan-50 text-cyan-800 border border-cyan-100" 
                                : inv.documentType === "Nota de Débito"
                                ? "bg-purple-50 text-purple-800 border border-purple-100"
                                : "bg-amber-50 text-amber-800 border border-amber-100"
                            }`}>
                              {inv.documentType}
                            </span>
                            
                            <span className="text-slate-400 font-medium">Nº: {inv.invoiceNumber}</span>
                          </div>

                          <h4 className="font-bold text-slate-900 text-base mt-1 flex items-center gap-1.5 flex-wrap">
                            {inv.provider}
                            <span className="text-[10px] text-slate-400 font-normal font-mono">({inv.juridica})</span>
                          </h4>

                          {inv.notes && (
                            <p className="text-xs text-slate-500 mt-1 italic max-w-xl">
                              "{inv.notes}"
                            </p>
                          )}

                          {/* Quick temporal metadata flow */}
                          <div className="flex items-center gap-4 mt-3 flex-wrap text-slate-400 text-xs">
                            <div>
                              Emisión: <span className="text-slate-600 font-medium">{new Date(inv.date).toLocaleDateString()}</span>
                            </div>
                            <div>
                              Vence: <span className="text-slate-600 font-medium">{new Date(inv.dueDate).toLocaleDateString()}</span>
                            </div>

                            {/* Overdue highlight */}
                            <span className={`inline-flex items-center gap-1 font-semibold text-[11px] ${
                              daysMeta.isOverdue && inv.status === "Pendiente"
                                ? "text-rose-600"
                                : daysMeta.days <= 7 && inv.status === "Pendiente"
                                ? "text-amber-600"
                                : "text-slate-400"
                            }`}>
                              {daysMeta.isOverdue && inv.status === "Pendiente" ? (
                                <AlertTriangle className="h-3.5 w-3.5" />
                              ) : null}
                              {inv.status === "Pendiente" ? daysMeta.label : "Completada"}
                            </span>
                          </div>
                        </div>

                        {/* 2. Amount and state column */}
                        <div className="text-left md:text-right shrink-0 flex flex-row md:flex-col items-center md:items-end justify-between md:justify-center w-full md:w-auto gap-4 md:gap-1 p-3 md:p-0 rounded-xl bg-slate-50 md:bg-transparent">
                          <div>
                            <span className="text-xs text-slate-400 block uppercase tracking-wider font-semibold">Total Documento</span>
                            <span className="text-xl font-black text-slate-950 font-mono">
                              {formatCurrency(inv.totalAmount, inv.currency)}
                            </span>
                          </div>

                          {/* Action toggle to quickly switch local monitoring status */}
                          <div className="flex flex-col items-start md:items-end gap-1.5 mt-1">
                            <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Estado Seguimiento Local</label>
                            <div className="flex rounded-lg border border-slate-200 bg-white p-0.5">
                              {(["Pendiente", "Pagada", "Rechazada"] as InvoiceStatus[]).map((st) => (
                                <button
                                  key={st}
                                  onClick={() => updateInvoiceStatus(inv.id, st)}
                                  className={`px-2 py-1 rounded text-[10px] font-bold cursor-pointer transition-all ${
                                    inv.status === st
                                      ? st === "Pagada" 
                                        ? "bg-emerald-600 text-white shadow-sm"
                                        : st === "Rechazada"
                                        ? "bg-rose-600 text-white shadow-sm"
                                        : "bg-amber-500 text-white shadow-sm"
                                      : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
                                  }`}
                                >
                                  {st}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                      </div>

                      {/* Oracle EBS Sync Status Row Banner */}
                      <div className="mt-4 pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-slate-50 text-[11px] px-3.5 py-2.5 rounded-xl">
                        <div className="flex items-center gap-2 text-slate-600">
                          <span className="font-bold text-slate-700 tracking-wider text-[10px] uppercase bg-slate-200/50 border border-slate-200 px-1.5 py-0.5 rounded">
                            EBS Sync
                          </span>
                          <span>
                            {inv.oracleEbsSync.synced ? (
                              inv.oracleEbsSync.ebsStatus === "NO_EXISTE" ? (
                                <span className="text-rose-600 font-medium">No se halló lote en ERP.</span>
                              ) : (
                                <span>
                                  Conectado con ID ERP <strong className="font-semibold text-slate-900 font-mono">{inv.oracleEbsSync.ebsInvoiceId}</strong>. 
                                  Estado en EBS: <strong className="font-semibold text-indigo-700 uppercase">{inv.oracleEbsSync.ebsStatus}</strong>
                                </span>
                              )
                            ) : (
                              <span className="text-slate-400 italic">No cotejado con base Oracle.</span>
                            )}
                          </span>
                        </div>

                        {/* Interactive actions for this invoice */}
                        <div className="flex items-center gap-2 self-end sm:self-auto">
                          {/* Send Reminder email button */}
                          {inv.status === "Pendiente" && (
                            <button
                              onClick={() => handleOpenReminderModal(inv)}
                              className="flex items-center gap-1.5 px-3 py-1 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-lg text-xs font-medium cursor-pointer transition-colors"
                            >
                              <Bell className="h-3 w-3 text-red-600" />
                              Notificar Vencimiento
                            </button>
                          )}

                          {/* Delete local invoice item */}
                          <button
                            onClick={() => deleteInvoice(inv.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded-md cursor-pointer transition-colors"
                            title="Eliminar registro local"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                    </div>
                  );
                })}
              </div>
            )}

          </div>

          {/* Integration instructions & architecture detail */}
          <OracleEbsGuide />

        </section>

      </main>

      {/* ==========================================
          MODALS & FLOATING OVERLAYS
          ========================================== */}

      {/* 1. Modal / Slideover window to tweak AI parsed Invoice before full list save */}
      {isEditingParsed && extractedInvoice && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl overflow-hidden border border-slate-100 text-left">
            
            <div className="p-6 bg-slate-950 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 bg-red-600 rounded-lg flex items-center justify-center font-bold text-white">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-50">Comprobación de Lectura</h3>
                  <p className="text-[11px] text-slate-400">Gemini ha leído la siguiente información de su comprobante.</p>
                </div>
              </div>
            </div>

            <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
              {/* Form group 1: Provider and Tax ID */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Nombre Emisor / Proveedor</label>
                  <input
                    type="text"
                    value={extractedInvoice.provider || ""}
                    onChange={(e) => setExtractedInvoice({ ...extractedInvoice, provider: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:bg-white focus:outline-none focus:border-red-600 transition-all"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">CUIT Emisor</label>
                  <input
                    type="text"
                    value={extractedInvoice.juridica || ""}
                    onChange={(e) => setExtractedInvoice({ ...extractedInvoice, juridica: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-800 focus:bg-white focus:outline-none focus:border-red-600 transition-all"
                    placeholder="30-00000000-0"
                  />
                </div>
              </div>

              {/* Form group 2: Invoice Code Number and Document Type */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Tipo de Documento</label>
                  <select
                    value={extractedInvoice.documentType || "Factura"}
                    onChange={(e) => setExtractedInvoice({ ...extractedInvoice, documentType: e.target.value as DocumentType })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:bg-white focus:outline-none focus:border-red-600 transition-all"
                  >
                    <option value="Factura">Factura</option>
                    <option value="Nota de Crédito">Nota de Crédito</option>
                    <option value="Nota de Débito">Nota de Débito</option>
                    <option value="Recibo">Recibo</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Número Comprobante</label>
                  <input
                    type="text"
                    value={extractedInvoice.invoiceNumber || ""}
                    onChange={(e) => setExtractedInvoice({ ...extractedInvoice, invoiceNumber: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-800 focus:bg-white focus:outline-none focus:border-red-600 transition-all"
                  />
                </div>
              </div>

              {/* Form group 3: Value Amount and Currency */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Importe Total</label>
                  <input
                    type="number"
                    value={extractedInvoice.totalAmount || 0}
                    onChange={(e) => setExtractedInvoice({ ...extractedInvoice, totalAmount: Number(e.target.value) })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-800 focus:bg-white focus:outline-none focus:border-red-600 transition-all"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Moneda</label>
                  <input
                    type="text"
                    value={extractedInvoice.currency || "ARS"}
                    onChange={(e) => setExtractedInvoice({ ...extractedInvoice, currency: e.target.value.toUpperCase() })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:bg-white focus:outline-none focus:border-red-600 transition-all"
                  />
                </div>
              </div>

              {/* Form group 4: Issue and Expiry Dateline */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Fecha de Emisión</label>
                  <input
                    type="date"
                    value={extractedInvoice.date || ""}
                    onChange={(e) => setExtractedInvoice({ ...extractedInvoice, date: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:bg-white focus:outline-none focus:border-red-600 transition-all"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Fecha de Vencimiento</label>
                  <input
                    type="date"
                    value={extractedInvoice.dueDate || ""}
                    onChange={(e) => setExtractedInvoice({ ...extractedInvoice, dueDate: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:bg-white focus:outline-none focus:border-red-600 transition-all"
                  />
                </div>
              </div>

              {/* Line Notes */}
              <div>
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Detalle / Conceptos</label>
                <textarea
                  value={extractedInvoice.notes || ""}
                  onChange={(e) => setExtractedInvoice({ ...extractedInvoice, notes: e.target.value })}
                  rows={2}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:bg-white focus:outline-none focus:border-red-600 transition-all"
                />
              </div>

            </div>

            <div className="p-6 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-3">
              <button
                onClick={() => { setExtractedInvoice(null); setIsEditingParsed(false); }}
                className="px-4 py-2 border border-slate-200 hover:bg-white rounded-xl text-xs font-semibold text-slate-600 transition-colors cursor-pointer"
              >
                Cancelar Carga
              </button>
              
              <button
                onClick={handleSaveExtractedInvoice}
                className="px-4 py-2 bg-slate-950 hover:bg-slate-900 rounded-xl text-xs font-semibold text-white transition-colors cursor-pointer flex items-center gap-1.5 shadow"
              >
                <Check className="h-3.5 w-3.5" />
                Validar y Subir al Tablero
              </button>
            </div>

          </div>
        </div>
      )}

      {/* 2. Modal: Reminder Dispatch & Logging */}
      {activeReminderInvoice && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl overflow-hidden border border-slate-100 text-left">
            <div className="p-6 bg-slate-950 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="h-5 w-5 text-red-500" />
                <div>
                  <h3 className="font-bold text-sm tracking-tight text-white">Recordatorio Automático</h3>
                  <p className="text-[10px] text-slate-400">Emisión de alerta por correo para gestión de cobranza</p>
                </div>
              </div>
            </div>

            <form onSubmit={handleSendReminderSubmit} className="p-6 space-y-4">
              
              {reminderSuccess ? (
                <div className="py-6 text-center space-y-3">
                  <div className="h-12 w-12 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                    <Check className="h-6 w-6" />
                  </div>
                  <p className="text-xs font-medium text-emerald-800 px-4">{reminderSuccess}</p>
                  <p className="text-[10px] text-slate-400">El historial de envío ha sido registrado en su base AP.</p>
                </div>
              ) : (
                <>
                  <div className="p-4 bg-amber-50 rounded-xl border border-amber-100 text-xs text-amber-900 leading-relaxed space-y-2">
                    <p>
                      <strong>Emisor Factura:</strong> {activeReminderInvoice.provider}
                    </p>
                    <p>
                      <strong>Comprobante Nº:</strong> {activeReminderInvoice.invoiceNumber}
                    </p>
                    <p>
                      <strong>Vencimiento:</strong> {new Date(activeReminderInvoice.dueDate).toLocaleDateString()} ({getDaysRemaining(activeReminderInvoice.dueDate).label})
                    </p>
                    <p>
                      <strong>Monto total a transferir:</strong> {formatCurrency(activeReminderInvoice.totalAmount, activeReminderInvoice.currency)}
                    </p>
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Destinatario del Correo de Alerta</label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                      <input
                        type="email"
                        required
                        value={reminderEmail}
                        onChange={(e) => setReminderEmail(e.target.value)}
                        placeholder="destinatario@newsan.com.ar"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-4 py-2.5 text-xs text-slate-800 focus:bg-white focus:outline-none focus:border-red-600 transition-all"
                      />
                    </div>
                  </div>

                  <p className="text-[10px] text-slate-500 leading-relaxed text-justify">
                    *Al enviar el recordatorio, se generará una alerta contable directa por lote en el correo seleccionado, adjuntando la factura sincronizada y exigiendo la liberación inmediata del pago en su base de Oracle AP de Newsan.
                  </p>

                  <div className="pt-4 border-t border-slate-50 flex justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => setActiveReminderInvoice(null)}
                      className="px-3 py-1.5 border border-slate-200 hover:bg-slate-50 rounded-lg text-xs font-semibold text-slate-600 transition-colors cursor-pointer"
                    >
                      Cerrar
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 bg-red-700 hover:bg-red-800 rounded-lg text-xs font-semibold text-white transition-colors cursor-pointer flex items-center gap-1 shadow-sm"
                    >
                      <Mail className="h-3 w-3" />
                      Enviar Recordatorio Correo
                    </button>
                  </div>
                </>
              )}

            </form>
          </div>
        </div>
      )}

    </div>
  );
}
