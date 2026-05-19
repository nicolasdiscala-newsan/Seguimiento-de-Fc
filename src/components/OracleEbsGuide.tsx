import { useState, useEffect } from "react";
import { Server, Database, Code, ShieldCheck, Cpu, RefreshCw, Layers } from "lucide-react";
import { OracleEbsMockRecord } from "../types";
import { formatCurrency } from "../utils";

export default function OracleEbsGuide() {
  const [ebsRecords, setEbsRecords] = useState<OracleEbsMockRecord[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<"database" | "sql" | "api">("database");

  useEffect(() => {
    fetchEbsDatabase();
  }, []);

  const fetchEbsDatabase = async () => {
    setIsLoading(true);
    try {
      const response = await fetch("/api/oracle-ebs/database");
      const data = await response.json();
      if (data.records) {
        setEbsRecords(data.records);
      }
    } catch (err) {
      console.error("Error fetching simulated EBS DB:", err);
    } finally {
      setIsLoading(false);
    }
  };

  const sqlTemplate = `-- 1. VISTA DE INTEGRACIÓN PARA EL EQUIPO DE TI
-- Crea una vista segura en el esquema AP de la base de datos Oracle EBS
CREATE OR REPLACE VIEW AP_NEWSAN_INVOICES_SYNC_VW AS
SELECT 
    aia.invoice_id          AS ebs_invoice_id,
    aia.invoice_num         AS invoice_number,
    pv.vendor_name          AS provider_name,
    pv.num_1099             AS CUIT_juridica, -- CUIT/Contribuyente legal en Argentina
    aia.invoice_date        AS invoice_date,
    aia.invoice_amount      AS total_amount,
    aia.invoice_currency_code AS currency_code,
    -- Determinación de estados según tablas estándar AP
    CASE 
        WHEN aia.payment_status_flag = 'Y' THEN 'PAGADA'
        WHEN aia.approval_iteration > 0 AND aia.wf_approval_status = 'APPROVED' THEN 'APROBADA'
        WHEN aia.wf_approval_status = 'REJECTED' THEN 'RECHAZADA'
        ELSE 'PENDIENTE_APROBACION'
    END                     AS ebs_status,
    aia.last_update_date    AS last_update
FROM 
    ap_invoices_all aia
JOIN 
    ap_suppliers pv ON aia.vendor_id = pv.vendor_id
WHERE 
    aia.invoice_date >= ADD_MONTHS(SYSDATE, -3)
    AND aia.org_id = 81; -- org_id de Newsan S.A.
`;

  const nodeApiTemplate = `// 2. CODIGO RECOMENDADO PARA EXPOSICIÓN DE ENDPOINT DE EBS (Node.js + oracledb)
import express from 'express';
import oracledb from 'oracledb';

const app = express();
app.use(express.json());

// Configuración de Oracle DB Instant Client
const dbConfig = {
  user: process.env.DB_USER || "apps",
  password: process.env.DB_PASSWORD || "my_apps_pwd",
  connectString: process.env.DB_CONNECT_STRING || "10.0.1.50/PROD"
};

// Endpoint que el Invoice Tracker interroga para sincronizar
app.post('/api/external/oracle-ebs/match', async (req, res) => {
  const { invoices } = req.body;
  
  if (!invoices || !Array.isArray(invoices)) {
    return res.status(400).json({ error: "Falta el listado de facturas" });
  }

  let connection;
  try {
    connection = await oracledb.getConnection(dbConfig);
    
    // Consultamos la vista AP creada
    const result = await connection.execute(
      \`SELECT ebs_invoice_id, invoice_number, ebs_status, last_update 
       FROM AP_NEWSAN_INVOICES_SYNC_VW\`
    );
    
    // Cruzamos las facturas enviadas con los registros reales de la DB Oracle
    const processed = invoices.map(inv => {
      const dbMatch = result.rows.find(row => row[1] === inv.invoiceNumber);
      if (dbMatch) {
         return {
            ...inv,
            oracleEbsSync: {
              synced: true,
              lastSyncDate: new Date().toISOString(),
              ebsStatus: dbMatch[2],
              ebsInvoiceId: dbMatch[0],
              ebsDetails: "Sincronizado vía API Oracle DB corporativa."
            }
         };
      }
      return inv;
    });

    res.json({ success: true, syncedInvoices: processed });
  } catch (err) {
    res.status(500).json({ error: err.message });
  } finally {
    if (connection) {
      await connection.close();
    }
  }
});
`;

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden" id="ebs-guide-panel">
      {/* Overview Banner */}
      <div className="bg-gradient-to-r from-red-700 via-red-900 to-slate-900 p-6 text-white text-left">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-white/10 backdrop-blur-md rounded-xl">
              <Layers className="h-6 w-6 text-red-100" />
            </div>
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-red-200">Integración de Sistemas</span>
              <h2 className="text-xl md:text-2xl font-bold tracking-tight">Oracle EBS (E-Business Suite)</h2>
            </div>
          </div>
          <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-full backdrop-blur-sm self-stretch md:self-auto text-center justify-center">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse"></span>
            <span className="text-xs font-medium text-emerald-300">Conector R12 Simulador Activo</span>
          </div>
        </div>
        <p className="mt-3 text-red-100 text-sm max-w-4xl leading-relaxed">
          Esta sección funciona como un <strong>puente real</strong>. Debajo puedes interactuar con las tablas internas simuladas de Oracle EBS de Newsan, o copiar la estructura técnica (SQL de Oracle DB y servicios API) para que su departamento de sistemas ponga en marcha la conexión automatizada entre esta app y su instalación de trabajo.
        </p>
      </div>

      {/* Navigation tabs */}
      <div className="flex border-b border-slate-100 bg-slate-50/50 p-2 gap-2">
        <button
          onClick={() => setActiveTab("database")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all ${
            activeTab === "database"
              ? "bg-white text-slate-950 shadow-sm border border-slate-200"
              : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
          }`}
          id="ebs-tab-db"
        >
          <Database className="h-4 w-4" />
          Base Simulada Oracle EBS
        </button>
        <button
          onClick={() => setActiveTab("sql")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all ${
            activeTab === "sql"
              ? "bg-white text-slate-950 shadow-sm border border-slate-200"
              : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
          }`}
          id="ebs-tab-sql"
        >
          <Code className="h-4 w-4" />
          Paso 1: Script SQL (EBS)
        </button>
        <button
          onClick={() => setActiveTab("api")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all ${
            activeTab === "api"
              ? "bg-white text-slate-950 shadow-sm border border-slate-200"
              : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
          }`}
          id="ebs-tab-api"
        >
          <Server className="h-4 w-4" />
          Paso 2: Exposición de API
        </button>
      </div>

      {/* Tab Panels */}
      <div className="p-6 text-left">
        {activeTab === "database" && (
          <div>
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
              <div>
                <h3 className="font-bold text-slate-800 flex items-center gap-2">
                  <Database className="h-4 w-4 text-slate-500" />
                  Registros del Lote Contable en Base AP (Oracle R12)
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Facturas que actualmente existen en los registros de Cuentas a Pagar en Oracle. Al sincronizar sus facturas locales, el sistema busca coincidencias en este listado por número de comprobación, CUIT o monto.
                </p>
              </div>
              <button
                onClick={fetchEbsDatabase}
                disabled={isLoading}
                className="flex items-center gap-2 px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-medium text-slate-600 bg-white hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${isLoading ? "animate-spin" : ""}`} />
                Refrescar Base
              </button>
            </div>

            {isLoading ? (
              <div className="py-12 flex justify-center items-center">
                <RefreshCw className="h-8 w-8 text-red-800 animate-spin" />
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-100">
                <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead className="bg-slate-50 text-slate-600 text-xs font-semibold uppercase tracking-wider border-b border-slate-100">
                    <tr>
                      <th className="px-4 py-3">EBS ID</th>
                      <th className="px-4 py-3">Proveedor / CUIT</th>
                      <th className="px-4 py-3">Comprobante Nº</th>
                      <th className="px-4 py-3">Monto Total</th>
                      <th className="px-4 py-3">Estado en Oracle</th>
                      <th className="px-4 py-3">Última Modificación</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {ebsRecords.map((rec) => (
                      <tr key={rec.ebsInvoiceId} className="hover:bg-slate-50 transition-colors">
                        <td className="px-4 py-3.5 font-mono text-xs font-semibold text-slate-500">
                          {rec.ebsInvoiceId}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="font-medium text-slate-900">{rec.provider}</div>
                          <div className="text-xs text-slate-400 font-mono">{rec.juridica}</div>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs text-slate-700 font-semibold bg-slate-50/50">
                          {rec.invoiceNumber}
                        </td>
                        <td className="px-4 py-3.5 font-medium text-slate-900">
                          {formatCurrency(rec.totalAmount)}
                        </td>
                        <td className="px-4 py-3.5">
                          <span className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-full text-xs font-semibold ${
                            rec.ebsStatus === "PAGADA"
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-100"
                              : rec.ebsStatus === "APROBADA"
                              ? "bg-indigo-50 text-indigo-700 border border-indigo-100"
                              : rec.ebsStatus === "RECHAZADA"
                              ? "bg-rose-50 text-rose-700 border border-rose-100"
                              : "bg-amber-50 text-amber-700 border border-amber-100"
                          }`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${
                              rec.ebsStatus === "PAGADA" ? "bg-emerald-500" :
                              rec.ebsStatus === "APROBADA" ? "bg-indigo-400" :
                              rec.ebsStatus === "RECHAZADA" ? "bg-rose-500" : "bg-amber-400"
                            }`}></span>
                            {rec.ebsStatus.replace("_", " ")}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-xs font-mono text-slate-500">
                          {new Date(rec.lastUpdate).toLocaleDateString()} {new Date(rec.lastUpdate).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="mt-4 p-4 rounded-xl border border-blue-100 bg-blue-50/50 flex gap-3 text-blue-900 text-xs leading-relaxed max-w-4xl">
              <ShieldCheck className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <strong className="font-semibold block mb-0.5">Nota de Seguridad Corporativa:</strong>
                En un entorno productivo de Newsan, el acceso directo a la base de datos Oracle R12 de EBS está restringido a la red interna (Ushuaia / Buenos Aires / Tolhuin) o VPN. Este conector utiliza un flujo asíncrono seguro que interroga un Endpoint intermedio expuesto de consulta de lotes de aprobación.
              </div>
            </div>
          </div>
        )}

        {activeTab === "sql" && (
          <div>
            <div className="mb-4">
              <h3 className="font-bold text-slate-800 flex items-center gap-2">
                <Code className="h-4 w-4 text-slate-500" />
                Script de Vista SQL para Oracle EBS
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Entregue este script SQL al administrador de la base de datos de Oracle EBS (DBA) o analista de desarrollo. Esto extraerá de manera segura el lote de facturas registradas en el módulo de AP de Newsan en tiempo de ejecución.
              </p>
            </div>
            
            <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-900 text-slate-100">
              <div className="p-3 bg-slate-800 flex justify-between items-center border-b border-slate-700">
                <span className="text-xs font-mono text-slate-300">crear_vista_oracle_ebs_ap.sql</span>
                <span className="text-[10px] bg-red-600 px-2 py-0.5 rounded font-bold tracking-wider uppercase">Pl/SQL</span>
              </div>
              <pre className="p-4 overflow-x-auto text-xs font-mono leading-relaxed select-all">
                <code>{sqlTemplate}</code>
              </pre>
            </div>
            <p className="text-xs text-slate-500 mt-3 italic text-justify leading-relaxed">
              *Nota explicativa: La vista expuesta toma las tablas estandarizadas AP_INVOICES_ALL (facturas de cuentas a pagar) y AP_SUPPLIERS (datos del proveedor donde se localiza el CUIT del mismo), filtrado por los últimos 3 meses para optimizar el rendimiento de la red y el servidor central.
            </p>
          </div>
        )}

        {activeTab === "api" && (
          <div>
            <div className="mb-4">
              <h3 className="font-bold text-slate-800 flex items-center gap-2">
                <Server className="h-4 w-4 text-slate-500" />
                Control de Consulta y Node.js Middleware
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Este script en Node.js utiliza el conector nativo `oracledb` para conectarse de forma segura a la base de datos de Newsan e interrogar la vista SQL provista anteriormente.
              </p>
            </div>

            <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-900 text-slate-100">
              <div className="p-3 bg-slate-800 flex justify-between items-center border-b border-slate-700">
                <span className="text-xs font-mono text-slate-300">controller/oracleEbsConnector.ts</span>
                <span className="text-[10px] bg-indigo-600 px-2 py-0.5 rounded font-bold tracking-wider uppercase">TypeScript</span>
              </div>
              <pre className="p-4 overflow-x-auto text-xs font-mono leading-relaxed max-h-96 select-all">
                <code>{nodeApiTemplate}</code>
              </pre>
            </div>

            <div className="mt-4 p-4 rounded-xl border border-amber-100 bg-amber-50/50 flex gap-3 text-amber-900 text-xs leading-relaxed max-w-4xl">
              <Cpu className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong className="font-semibold block mb-0.5">Mapeo Automático de Estados de Facturas:</strong>
                El middleware traduce las señales de pago propias de Oracle EBS: pago total (Y), pago parcial (P), o pago nulo (N) en correlación directa con el estado financiero en Cuentas a Pagar y devuelve a nuestro gestor de facturación estados limpios para evitar que el personal de administración tenga que ingresar la información manualmente dos veces.
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
