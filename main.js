// main.js (Electron Main Process)
const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const fs = require('fs');
const os = require('os');

let mainWindow;
let db;
let getLlama, LlamaChatSession, LlamaJsonSchemaGrammar;
let llama;
let llamaModel;
let llamaContext;
let engineReady = false;          // true only when model is fully loaded & usable
let engineError = '';             // last init error message for IPC reporting
let llamaGrammar;

// ── Persistent chat session for the AI Financial Assistant ──────────────────
// Re-used across turns so the model has full conversation memory.
// Reset when user clicks "Clear" (reset-assistant IPC).
let assistantSession = null;
let assistantContextSequence = null;

// Helper to detect if an error is GPU/Vulkan-related
function isGpuOrVulkanError(error) {
  if (!error) return false;
  const msg = (error.message || String(error)).toLowerCase();
  return (
    msg.includes('vulkan') ||
    msg.includes('vk::') ||
    msg.includes('device lost') ||
    msg.includes('device_lost') ||
    msg.includes('ggml_vk') ||
    msg.includes('cuda') ||
    msg.includes('insufficient memory') ||
    msg.includes('outofmemory')
  );
}

// Helper to save forcing CPU mode settings
function setLlamaCpuMode(forceCpu) {
  try {
    const settingsPath = path.join(app.getPath('userData'), 'llama_settings.json');
    fs.writeFileSync(settingsPath, JSON.stringify({ forceCpu }), 'utf8');
    console.log(`[Llama.cpp] Persisted llama settings: forceCpu = ${forceCpu}`);
  } catch (e) {
    console.error('[Llama.cpp] Failed to write settings file:', e);
  }
}

// Check if system meets minimum specifications for AI & OCR
function checkSystemSpecs() {
  const totalMem = os.totalmem();
  const minMem = 4 * 1024 * 1024 * 1024; // 4 GB in bytes
  const arch = process.arch;

  console.log(`[System Check] RAM: ${(totalMem / (1024 * 1024 * 1024)).toFixed(2)} GB, Architecture: ${arch}`);

  if (totalMem < minMem) {
    console.warn(`[System Check] Failed: RAM is below 4 GB limit.`);
    return {
      passed: false,
      reason: 'insufficient-ram',
      message: `Your device has only ${(totalMem / (1024 * 1024 * 1024)).toFixed(2)} GB RAM. A minimum of 4 GB RAM is required for OCR extraction and local AI features.`
    };
  }

  if (arch !== 'x64' && arch !== 'arm64') {
    console.warn(`[System Check] Failed: CPU architecture ${arch} is unsupported.`);
    return {
      passed: false,
      reason: 'unsupported-arch',
      message: `Your CPU architecture (${arch}) is not supported. The local AI engine requires a 64-bit x64 or ARM64 operating system.`
    };
  }

  return { passed: true };
}

// Dynamic ESM loader to handle node-llama-cpp's top-level await graph safely in CommonJS
async function loadLlamaModules() {
  try {
    const llamaCpp = await import('node-llama-cpp');
    getLlama = llamaCpp.getLlama;
    LlamaChatSession = llamaCpp.LlamaChatSession;
    LlamaJsonSchemaGrammar = llamaCpp.LlamaJsonSchemaGrammar;
    console.log('[Llama.cpp] Native C++ modules loaded successfully via ESM dynamic import().');
  } catch (err) {
    console.error('[Llama.cpp] Failed to load node-llama-cpp modules natively:', err.message);
  }
}

// db is initialized inside app.on('ready') — see below


// 2. Initialize Native Embedded Llama.cpp Engine
async function initEmbeddedLlama() {
  engineReady = false;

  const specCheck = checkSystemSpecs();
  if (!specCheck.passed) {
    engineReady = false;
    engineError = `system-spec-fail:${specCheck.message}`;
    console.error('[Llama.cpp] System spec check failed:', specCheck.message);
    return;
  }

  // Dispose any previous (broken) instances so a clean retry is possible
  try { await llamaContext?.dispose(); }  catch (_) {}
  try { await llamaModel?.dispose(); }    catch (_) {}
  try { await llama?.dispose(); }        catch (_) {}
  llama = null; llamaModel = null; llamaContext = null;
  assistantSession = null; assistantContextSequence = null;

  // If the module never loaded (e.g. first startup on a new machine before
  // asarUnpack fix), try one more time now.
  if (!getLlama) await loadLlamaModules();

  if (!getLlama) {
    engineError = 'incompatible-cpu';
    console.warn('[Llama.cpp] node-llama-cpp could not be imported — binaries may be missing.');
    return;
  }

  // Load Llama settings (to check if CPU mode was previously forced)
  const settingsPath = path.join(app.getPath('userData'), 'llama_settings.json');
  let forceCpu = false;
  try {
    if (fs.existsSync(settingsPath)) {
      const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
      if (settings.forceCpu) {
        forceCpu = true;
        console.log('[Llama.cpp] settings.json specifies forcing CPU mode.');
      }
    }
  } catch (e) {
    console.error('[Llama.cpp] Failed to read settings file:', e);
  }

  try {
    const modelPath = getModelPath();

    console.log('[Llama.cpp] Searching for GGUF model binary at:', modelPath);

    if (!fs.existsSync(modelPath)) {
      engineError = 'not-downloaded';
      console.warn('[Llama.cpp] Model not found — AI features disabled until user downloads it.');
      return;
    }

    console.log('[Llama.cpp] Starting hardware-accelerated local AI context...');

    // 1. Initialize the Llama engine instance
    if (forceCpu) {
      console.log('[Llama.cpp] Initializing Llama with GPU disabled (CPU mode)...');
      llama = await getLlama({ gpu: false });
    } else {
      console.log('[Llama.cpp] Initializing Llama with default GPU auto-detection...');
      llama = await getLlama();
    }
    
    // 2. Load the model
    llamaModel = await llama.loadModel({
      modelPath: modelPath
    });
    
    // 3. Create the context — allocate 2 sequences so concurrent/overlapping calls
    //    don't immediately exhaust the single-sequence pool.
    llamaContext = await llamaModel.createContext({ sequences: 2 });
    
    // Create the schema grammar once to reuse across inferences
    if (LlamaJsonSchemaGrammar) {
      console.log('[Llama.cpp] Compiling native JSON schema grammar...');
      llamaGrammar = new LlamaJsonSchemaGrammar(llama, {
        type: "object",
        properties: {
          vendorName: { type: "string", maxLength: 80 },
          taxId: { type: ["string", "null"], maxLength: 30 },
          invoiceNumber: { type: ["string", "null"], maxLength: 30 },
          invoiceDate: { type: ["string", "null"], maxLength: 20 },
          dueDate: { type: ["string", "null"], maxLength: 20 },
          paymentTerms: { type: ["string", "null"], maxLength: 50 },
          subtotal: { type: "number" },
          taxAmount: { type: "number" },
          grandTotal: { type: "number" },
          lineItems: {
            type: "array",
            maxItems: 15,
            items: {
              type: "object",
              properties: {
                description: { type: "string", maxLength: 80 },
                quantity: { type: "number" },
                unitPrice: { type: "number" },
                amount: { type: "number" }
              },
              required: ["description", "quantity", "unitPrice", "amount"]
            }
          }
        },
        required: [
          "vendorName",
          "taxId",
          "invoiceNumber",
          "invoiceDate",
          "dueDate",
          "paymentTerms",
          "subtotal",
          "taxAmount",
          "grandTotal",
          "lineItems"
        ]
      });
      console.log('[Llama.cpp] Native JSON schema grammar compiled successfully.');
    }
    
    console.log('[Llama.cpp] Native C++ engine successfully loaded and listening!');
    engineReady = true;
    engineError = '';
  } catch (error) {
    engineReady = false;
    // Produce a human-readable reason
    const msg = error?.message || String(error);

    // If it's a GPU/Vulkan error and we haven't forced CPU mode yet, try falling back immediately!
    if (!forceCpu && isGpuOrVulkanError(error)) {
      console.warn('[Llama.cpp] GPU/Vulkan error occurred during initialization. Retrying in CPU mode...');
      setLlamaCpuMode(true);
      return initEmbeddedLlama();
    }

    if (msg.toLowerCase().includes('eval')) {
      engineError = 'incompatible-cpu';   // WASM eval blocked → CPU/binary mismatch
    } else if (msg.toLowerCase().includes('avx')) {
      engineError = 'incompatible-cpu';
    } else {
      engineError = msg;
    }
    console.error('[Llama.cpp] Initialization failed:', msg);
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    backgroundColor: '#020617', // Match custom slate-950 premium dark UI
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  // Load compiled Angular index file, unless --dev flag is present
  const isDev = process.argv.includes('--dev');
  const staticPath = path.join(__dirname, 'dist/aether-docs/browser/index.html');

  if (!isDev && fs.existsSync(staticPath)) {
    console.log('[Electron] Loading compiled production assets from:', staticPath);
    mainWindow.loadFile(staticPath);
  } else {
    console.log('[Electron] Dev mode — loading Angular dev server: http://localhost:4200');
    mainWindow.loadURL('http://localhost:4200');
  }

  // Gracefully show window when assets render
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });
  
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.on('ready', async () => {
  // 1. Initialize SQLite — must happen after app is ready so getPath() works
  const userDataPath = app.getPath('userData');
  if (!fs.existsSync(userDataPath)) {
    fs.mkdirSync(userDataPath, { recursive: true });
  }
  const dbPath = path.join(userDataPath, 'aether_docs_desktop.db');

  db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
      console.error('[SQLite] Connection error:', err);
    } else {
      console.log('[SQLite] Local database initialized at:', dbPath);
      db.run(`CREATE TABLE IF NOT EXISTS documents (
        id TEXT PRIMARY KEY,
        fileName TEXT,
        fileSize INTEGER,
        status TEXT,
        rawText TEXT,
        base64Image TEXT,
        fileBase64 TEXT,
        filePath TEXT,
        extractedData TEXT,
        auditLogs TEXT,
        createdAt TEXT
      )`, (createErr) => {
        if (!createErr) {
          db.run(`ALTER TABLE documents ADD COLUMN fileBase64 TEXT`, () => {});
          db.run(`ALTER TABLE documents ADD COLUMN filePath TEXT`, () => {});
          db.run(`ALTER TABLE documents ADD COLUMN linkedTransactionId TEXT`, () => {});
        }
      });

      // Vendor intelligence tables
      db.run(`CREATE TABLE IF NOT EXISTS vendors (
        id TEXT PRIMARY KEY,
        name TEXT,
        taxId TEXT,
        currency TEXT,
        paymentTerms TEXT,
        invoiceCount INTEGER DEFAULT 1,
        lastSeen TEXT,
        nameAliases TEXT
      )`, () => {});

      db.run(`CREATE TABLE IF NOT EXISTS vendor_corrections (
        id TEXT PRIMARY KEY,
        vendorName TEXT,
        field TEXT,
        wrongValue TEXT,
        correctValue TEXT,
        occurrences INTEGER DEFAULT 1,
        createdAt TEXT
      )`, () => {});

      // Finance module tables
      db.run(`CREATE TABLE IF NOT EXISTS transactions (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        category TEXT,
        subCategory TEXT,
        amount REAL DEFAULT 0,
        currency TEXT DEFAULT 'USD',
        date TEXT,
        description TEXT,
        vendor TEXT,
        referenceNo TEXT,
        taxAmount REAL DEFAULT 0,
        source TEXT DEFAULT 'manual',
        attachmentPath TEXT,
        status TEXT DEFAULT 'confirmed',
        tags TEXT,
        createdAt TEXT,
        auditLogs TEXT,
        linkedDocumentId TEXT
      )`, (err) => {
        if (!err) {
          db.run(`ALTER TABLE transactions ADD COLUMN linkedDocumentId TEXT`, () => {});
        }
      });

      db.run(`CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        name TEXT NOT NULL,
        subCategories TEXT,
        color TEXT,
        icon TEXT
      )`, () => {});
    }
  });

  createWindow();
  await loadLlamaModules();
  await initEmbeddedLlama();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    if (db) db.close();
    app.quit();
  }
});

// 3. IPC Database Bridge Handlers
ipcMain.handle('get-documents', async () => {
  return new Promise((resolve, reject) => {
    db.all("SELECT * FROM documents ORDER BY createdAt DESC", [], (err, rows) => {
      if (err) {
        reject(err);
      } else {
        // Parse serialized JSON columns back into native JS objects
        const processed = rows.map(r => ({
          ...r,
          extractedData: r.extractedData ? JSON.parse(r.extractedData) : undefined,
          auditLogs: r.auditLogs ? JSON.parse(r.auditLogs) : [],
          linkedTransactionId: r.linkedTransactionId || null
        }));
        resolve(processed);
      }
    });
  });
});

ipcMain.handle('save-document', async (event, doc) => {
  return new Promise((resolve, reject) => {
    const stmt = db.prepare(`INSERT OR REPLACE INTO documents
      (id, fileName, fileSize, status, rawText, base64Image, fileBase64, filePath, extractedData, auditLogs, createdAt, linkedTransactionId)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

    const extractedDataStr = doc.extractedData ? JSON.stringify(doc.extractedData) : null;
    const auditLogsStr = doc.auditLogs ? JSON.stringify(doc.auditLogs) : '[]';

    stmt.run(
      doc.id,
      doc.fileName,
      doc.fileSize,
      doc.status,
      doc.rawText || '',
      doc.base64Image || '',
      doc.fileBase64 || '',
      doc.filePath || '',
      extractedDataStr,
      auditLogsStr,
      doc.createdAt,
      doc.linkedTransactionId || null,
      (err) => {
        if (err) reject(err);
        else resolve(true);
      }
    );
  });
});

ipcMain.handle('delete-document', async (event, id) => {
  return new Promise((resolve, reject) => {
    db.run("DELETE FROM documents WHERE id = ?", [id], (err) => {
      if (err) reject(err);
      else resolve(true);
    });
  });
});

// 4. IPC: Lazy file preview — read file from disk and return base64 on demand
ipcMain.handle('read-file-base64', async (event, filePath) => {
  if (!filePath) throw new Error('No file path provided.');
  const buffer = await fs.promises.readFile(filePath);
  return buffer.toString('base64');
});

// ── Vendor Intelligence IPC Handlers ─────────────────────────────────────────

ipcMain.handle('save-vendor', async (event, profile) => {
  return new Promise((resolve, reject) => {
    db.run(
      `INSERT INTO vendors (id, name, taxId, currency, paymentTerms, invoiceCount, lastSeen, nameAliases)
       VALUES (?, ?, ?, ?, ?, 1, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         taxId = COALESCE(NULLIF(excluded.taxId,''), taxId),
         currency = COALESCE(NULLIF(excluded.currency,''), currency),
         paymentTerms = COALESCE(NULLIF(excluded.paymentTerms,''), paymentTerms),
         invoiceCount = invoiceCount + 1,
         lastSeen = excluded.lastSeen,
         nameAliases = excluded.nameAliases`,
      [profile.id, profile.name, profile.taxId || '', profile.currency || '',
       profile.paymentTerms || '', profile.lastSeen, JSON.stringify(profile.nameAliases || [])],
      (err) => err ? reject(err) : resolve(true)
    );
  });
});

ipcMain.handle('search-vendor', async (event, name) => {
  if (!name || name.trim().length < 2) return null;
  return new Promise((resolve, reject) => {
    db.get(
      `SELECT * FROM vendors WHERE name LIKE ? OR nameAliases LIKE ? LIMIT 1`,
      [`%${name.trim()}%`, `%${name.trim()}%`],
      (err, row) => {
        if (err) { reject(err); return; }
        if (!row) { resolve(null); return; }
        resolve({ ...row, nameAliases: row.nameAliases ? JSON.parse(row.nameAliases) : [] });
      }
    );
  });
});

ipcMain.handle('get-corrections', async (event, vendorName) => {
  if (!vendorName) return [];
  return new Promise((resolve, reject) => {
    db.all(
      `SELECT * FROM vendor_corrections WHERE vendorName = ? ORDER BY occurrences DESC`,
      [vendorName],
      (err, rows) => err ? reject(err) : resolve(rows || [])
    );
  });
});

ipcMain.handle('save-correction', async (event, correction) => {
  const id = `corr_${correction.vendorName}_${correction.field}`.replace(/\s+/g, '_').substring(0, 100);
  return new Promise((resolve, reject) => {
    db.run(
      `INSERT INTO vendor_corrections (id, vendorName, field, wrongValue, correctValue, occurrences, createdAt)
       VALUES (?, ?, ?, ?, ?, 1, ?)
       ON CONFLICT(id) DO UPDATE SET
         correctValue = excluded.correctValue,
         wrongValue = excluded.wrongValue,
         occurrences = occurrences + 1`,
      [id, correction.vendorName, correction.field,
       correction.wrongValue || '', correction.correctValue, new Date().toISOString()],
      (err) => err ? reject(err) : resolve(true)
    );
  });
});

// ── Transaction IPC Handlers ──────────────────────────────────────────────────

ipcMain.handle('get-transactions', async (event, filters = {}) => {
  return new Promise((resolve, reject) => {
    let query = 'SELECT * FROM transactions';
    const params = [];
    const conditions = [];
    if (filters.type)     { conditions.push('type = ?');     params.push(filters.type); }
    if (filters.category) { conditions.push('category = ?'); params.push(filters.category); }
    if (filters.from)     { conditions.push('date >= ?');    params.push(filters.from); }
    if (filters.to)       { conditions.push('date <= ?');    params.push(filters.to); }
    if (conditions.length) query += ' WHERE ' + conditions.join(' AND ');
    query += ' ORDER BY date DESC, createdAt DESC';
    db.all(query, params, (err, rows) => {
      if (err) { reject(err); return; }
      resolve((rows || []).map(r => ({
        ...r,
        tags: r.tags ? JSON.parse(r.tags) : [],
        auditLogs: r.auditLogs ? JSON.parse(r.auditLogs) : []
      })));
    });
  });
});

ipcMain.handle('save-transaction', async (event, txn) => {
  return new Promise((resolve, reject) => {
    db.run(
      `INSERT OR REPLACE INTO transactions
       (id, type, category, subCategory, amount, currency, date, description,
        vendor, referenceNo, taxAmount, source, attachmentPath, status, tags, createdAt, auditLogs, linkedDocumentId)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [txn.id, txn.type, txn.category || '', txn.subCategory || '',
       txn.amount || 0, txn.currency || 'USD', txn.date, txn.description || '',
       txn.vendor || '', txn.referenceNo || '', txn.taxAmount || 0,
       txn.source || 'manual', txn.attachmentPath || '', txn.status || 'confirmed',
       JSON.stringify(txn.tags || []), txn.createdAt, JSON.stringify(txn.auditLogs || []),
       txn.linkedDocumentId || null],
      (err) => err ? reject(err) : resolve(true)
    );
  });
});

ipcMain.handle('delete-transaction', async (event, id) => {
  return new Promise((resolve, reject) => {
    db.run('DELETE FROM transactions WHERE id = ?', [id], (err) => err ? reject(err) : resolve(true));
  });
});

ipcMain.handle('get-transaction-summary', async () => {
  return new Promise((resolve, reject) => {
    db.all(
      `SELECT type, category, SUM(amount) as total, COUNT(*) as count
       FROM transactions GROUP BY type, category ORDER BY total DESC`,
      [],
      (err, rows) => err ? reject(err) : resolve(rows || [])
    );
  });
});

// ── Category IPC Handlers ──────────────────────────────────────────────────────

ipcMain.handle('get-categories', async (event, type) => {
  return new Promise((resolve, reject) => {
    const query = type ? 'SELECT * FROM categories WHERE type = ?' : 'SELECT * FROM categories';
    const params = type ? [type] : [];
    db.all(query, params, (err, rows) => {
      if (err) { reject(err); return; }
      resolve((rows || []).map(r => ({ ...r, subCategories: r.subCategories ? JSON.parse(r.subCategories) : [] })));
    });
  });
});

ipcMain.handle('save-category', async (event, cat) => {
  return new Promise((resolve, reject) => {
    db.run(
      `INSERT OR REPLACE INTO categories (id, type, name, subCategories, color, icon)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [cat.id, cat.type, cat.name, JSON.stringify(cat.subCategories || []), cat.color || '', cat.icon || ''],
      (err) => err ? reject(err) : resolve(true)
    );
  });
});

// ── Clear All Data (full database wipe) ──────────────────────────────────────

ipcMain.handle('clear-all-data', async () => {
  const tables = ['documents', 'vendors', 'vendor_corrections', 'transactions', 'categories'];
  return new Promise((resolve, reject) => {
    db.serialize(() => {
      let failed = false;
      tables.forEach(table => {
        db.run(`DELETE FROM ${table}`, [], (err) => {
          if (err && !failed) {
            failed = true;
            console.error(`[SQLite] Failed to clear table "${table}":`, err);
            reject(err);
          } else {
            console.log(`[SQLite] Table "${table}" cleared.`);
          }
        });
      });
      // Resolve after all statements are queued (serialize guarantees order)
      db.run('SELECT 1', [], (err) => {
        if (!failed) resolve(true);
      });
    });
  });
});

// ── Demo Data Helpers ─────────────────────────────────────────────────────────

ipcMain.handle('delete-demo-data', async () => {
  return new Promise((resolve, reject) => {
    db.run(
      "DELETE FROM transactions WHERE tags LIKE '%__demo__%'",
      [],
      function (err) { err ? reject(err) : resolve(this.changes); }
    );
  });
});

ipcMain.handle('delete-demo-documents', async () => {
  return new Promise((resolve, reject) => {
    db.run(
      "DELETE FROM documents WHERE filePath = '__demo__'",
      [],
      function (err) { err ? reject(err) : resolve(this.changes); }
    );
  });
});

// ── Excel Export ─────────────────────────────────────────────────────────────

ipcMain.handle('export-invoices-excel', async (event, docs) => {
  const { dialog } = require('electron');
  const XLSX = require('xlsx');

  // Ask user where to save
  const result = await dialog.showSaveDialog({
    title: 'Export Invoices to Excel',
    defaultPath: `invoices_export_${new Date().toISOString().split('T')[0]}.xlsx`,
    filters: [{ name: 'Excel Workbook', extensions: ['xlsx'] }]
  });

  if (result.canceled || !result.filePath) return { cancelled: true };

  // ── Sheet 1: Invoice Summary ──────────────────────────────────────────────
  const summaryRows = docs.map(d => ({
    'Invoice Name':       d.fileName || '',
    'Invoice Number':     d.extractedData?.invoiceNumber || '',
    'Vendor':             d.vendor || d.extractedData?.vendorName || '',
    'Tax ID':             d.extractedData?.taxId || '',
    'Invoice Date':       d.extractedData?.invoiceDate || '',
    'Due Date':           d.extractedData?.dueDate || '',
    'Payment Terms':      d.extractedData?.paymentTerms || '',
    'Currency':           d.currency || 'USD',
    'Subtotal':           d.extractedData?.subtotal ?? d.amount ?? 0,
    'Tax Amount':         d.extractedData?.taxAmount ?? 0,
    'Grand Total':        d.extractedData?.grandTotal ?? d.amount ?? 0,
    'Status':             d.status || '',
    'Confidence Score':   d.confidenceScore != null ? d.confidenceScore + '%' : '',
    'Linked Transaction': d.linkedTransactionId || '',
    'Source':             d.filePath === 'manual' ? 'Manual Entry' : (d.filePath === '__demo__' ? 'Demo Data' : 'Uploaded File'),
    'Created At':         d.createdAt ? new Date(d.createdAt).toLocaleString() : ''
  }));

  // ── Sheet 2: Line Items ───────────────────────────────────────────────────
  const lineRows = [];
  docs.forEach(d => {
    (d.extractedData?.lineItems || []).forEach(li => {
      lineRows.push({
        'Invoice Name':   d.fileName || '',
        'Invoice Number': d.extractedData?.invoiceNumber || '',
        'Vendor':         d.vendor || '',
        'Currency':       d.currency || 'USD',
        'Description':    li.description || '',
        'Quantity':       li.quantity || 0,
        'Unit Price':     li.unitPrice || 0,
        'Line Total':     li.amount || 0
      });
    });
  });

  const wb = XLSX.utils.book_new();

  const ws1 = XLSX.utils.json_to_sheet(summaryRows);
  // Auto column widths (rough estimate)
  ws1['!cols'] = [20, 18, 24, 16, 14, 14, 16, 10, 12, 12, 14, 12, 16, 24, 16, 20]
    .map(w => ({ wch: w }));
  XLSX.utils.book_append_sheet(wb, ws1, 'Invoice Summary');

  if (lineRows.length > 0) {
    const ws2 = XLSX.utils.json_to_sheet(lineRows);
    ws2['!cols'] = [24, 18, 24, 10, 36, 10, 12, 14].map(w => ({ wch: w }));
    XLSX.utils.book_append_sheet(wb, ws2, 'Line Items');
  }

  XLSX.writeFile(wb, result.filePath);
  return { success: true, path: result.filePath };
});

ipcMain.handle('export-transactions-excel', async (event, txns) => {
  const { dialog } = require('electron');
  const XLSX = require('xlsx');

  const result = await dialog.showSaveDialog({
    title: 'Export Transactions to Excel',
    defaultPath: `transactions_export_${new Date().toISOString().split('T')[0]}.xlsx`,
    filters: [{ name: 'Excel Workbook', extensions: ['xlsx'] }]
  });

  if (result.canceled || !result.filePath) return { cancelled: true };

  const rows = txns.map(t => ({
    'Date':              t.date || '',
    'Type':              t.type || '',
    'Category':          t.category || '',
    'Sub-Category':      t.subCategory || '',
    'Description':       t.description || '',
    'Vendor':            t.vendor || '',
    'Reference No.':     t.referenceNo || '',
    'Currency':          t.currency || '',
    'Amount':            t.amount || 0,
    'Tax Amount':        t.taxAmount || 0,
    'Source':            t.source || '',
    'Status':            t.status || '',
    'Tags':              (t.tags || []).join(', '),
    'Linked Invoice':    t.linkedDocumentId || '',
    'Created At':        t.createdAt ? new Date(t.createdAt).toLocaleString() : ''
  }));

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [14, 10, 20, 18, 36, 22, 16, 10, 12, 12, 10, 12, 20, 24, 20].map(w => ({ wch: w }));
  XLSX.utils.book_append_sheet(wb, ws, 'Transactions');

  XLSX.writeFile(wb, result.filePath);
  return { success: true, path: result.filePath };
});

ipcMain.on('show-alert-sync', (event, message) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  dialog.showMessageBoxSync(win, {
    type: 'info',
    title: 'jaslens.ai',
    message: String(message),
    buttons: ['OK']
  });
  event.returnValue = true;
});

ipcMain.on('show-confirm-sync', (event, message) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const choice = dialog.showMessageBoxSync(win, {
    type: 'question',
    title: 'Confirm Action',
    message: String(message),
    buttons: ['Cancel', 'OK'],
    defaultId: 1,
    cancelId: 0
  });
  event.returnValue = (choice === 1);
});

ipcMain.on('refocus-window', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win) {
    win.blur();
    win.focus();
  }
});

// ── AI Financial Assistant ────────────────────────────────────────────────────

// ── Layer 1: keyword-based off-topic guard ────────────────────────────────────
// If none of these words appear, the question is almost certainly not about
// the user's business data — return a canned refusal without touching the model.
const FINANCIAL_KEYWORDS = [
  // English — transactions & money
  'income','expense','expenses','revenue','profit','loss','invoice','invoices',
  'transaction','transactions','vendor','vendors','payment','payments','budget',
  'tax','salary','salaries','category','categories','amount','amounts','total',
  'totals','balance','month','months','year','years','quarter','report','reports',
  'spending','cost','costs','fee','fees','billing','charge','refund','receipt',
  'purchase','purchases','sale','sales','paid','pay','money','fund','cash',
  'account','accounts','ledger','record','records','data','database','business',
  'company','finance','finances','financial','earning','earnings','net','gross',
  'currency','dollar','dollars','usd','sar','aed','eur','gbp','egp','qar','kwd',
  'trend','trends','analysis','breakdown','summary','compare','comparison',
  'highest','lowest','most','least','top','average','weekly','monthly','annual',
  'quarterly','daily','document','documents','approval','approved','rejected',
  'pending','status','linked','tracker','flow','asset','liability','debit',
  'credit','payable','receivable','profit','margin','overhead','utility',
  'utilities','marketing','rent','subscription','subscriptions','insurance',
  'maintenance','travel','supplier','suppliers','client','clients','contract',
  'today','yesterday','spend','spends','spent','earn','earns','earned','day',
  'days','week','weeks','show','display','get','find','search','how much','what did',
  // Arabic
  'دخل','مصروف','مصروفات','فاتورة','فواتير','ربح','خسارة','ميزانية','ضريبة',
  'ضرائب','راتب','رواتب','مبيعات','إيراد','إيرادات','مدفوع','دفع','فئة',
  'فئات','مجموع','رصيد','شهر','أشهر','سنة','سنوات','ربع','تقرير','تقارير',
  'بيانات','مبلغ','بائع','تكلفة','تكاليف','عملة','ريال','درهم','يورو','جنيه',
  'حساب','حسابات','سجل','أعمال','شركة','مالي','مالية','أرباح','صافي','إجمالي',
  'مشتريات','عميل','عملاء','مورد','موردين','مصاريف','إنفاق','رسوم','اشتراك',
  'اليوم','أمس','امس','يوم','أسبوع','اسبوع','صرف','صرفته','صرفنا','كسب','كسبته','ربحنا','عرض','كم','ماذا'
];

const OFF_TOPIC_REPLY =
`أنا مساعدك المالي المخصص لبيانات عملك فقط. لا أستطيع الإجابة عن مواضيع خارج نطاق بيانات شركتك.

I'm your dedicated financial data analyst — I only answer questions about your business data.

✅ Ask me about:
  • Transactions, expenses, income & revenue
  • Invoice status, vendors & payments
  • Monthly/yearly summaries & category breakdowns
  • Net balance, tax amounts, top spenders

❌ I cannot help with general topics, coding, math, news, personal advice, or anything unrelated to your financial records.`;

function isFinancialQuestion(text) {
  const lower = text.toLowerCase();
  return FINANCIAL_KEYWORDS.some(kw => lower.includes(kw));
}

// ── Helper: build live DB context string ─────────────────────────────────────
async function buildAssistantContext() {
  const today = new Date();
  const todayStr = today.toISOString().split('T')[0];
  const todayDOW = today.toLocaleDateString('en-US', { weekday: 'long' });
  const currentDateTime = `${todayDOW}, ${todayStr}`;

  const [transactions, documents] = await Promise.all([
    new Promise((resolve, reject) => {
      db.all('SELECT * FROM transactions ORDER BY date DESC LIMIT 200', [], (err, rows) => {
        err ? reject(err) : resolve(rows || []);
      });
    }),
    new Promise((resolve, reject) => {
      db.all('SELECT id, fileName, status, extractedData, linkedTransactionId, createdAt FROM documents ORDER BY createdAt DESC LIMIT 100', [], (err, rows) => {
        err ? reject(err) : resolve(rows || []);
      });
    })
  ]);

  const parsedDocs = documents.map(doc => {
    let ed = null;
    try { ed = doc.extractedData ? JSON.parse(doc.extractedData) : null; } catch (_) {}
    return { ...doc, ed };
  });

  let totalIncome = 0, totalExpense = 0;
  const expenseByCat = {}, incomeByCat = {}, monthly = {};
  transactions.forEach(t => {
    const amt = Number(t.amount) || 0;
    const month = (t.date || '').substring(0, 7);
    if (t.type === 'income') { totalIncome += amt; incomeByCat[t.category] = (incomeByCat[t.category] || 0) + amt; }
    else { totalExpense += amt; expenseByCat[t.category] = (expenseByCat[t.category] || 0) + amt; }
    if (month) {
      if (!monthly[month]) monthly[month] = { income: 0, expense: 0 };
      monthly[month][t.type === 'income' ? 'income' : 'expense'] += amt;
    }
  });

  const docByStatus = { uploaded: 0, extracted: 0, approved: 0, rejected: 0, processing: 0 };
  let approvedTotal = 0;
  const vendorInvoices = {};
  parsedDocs.forEach(doc => {
    docByStatus[doc.status] = (docByStatus[doc.status] || 0) + 1;
    if (doc.ed) {
      const amt = Number(doc.ed.grandTotal || doc.ed.subtotal || 0);
      const cur = doc.ed.currency || 'USD';
      const vendor = doc.ed.vendorName || 'Unknown Vendor';
      if (doc.status === 'approved') approvedTotal += amt;
      if (!vendorInvoices[vendor]) vendorInvoices[vendor] = { count: 0, total: 0, currency: cur };
      vendorInvoices[vendor].count++;
      vendorInvoices[vendor].total += amt;
    }
  });

  const fmt = (n) => Number(n).toFixed(2);
  const topExpCats = Object.entries(expenseByCat).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `  ${k}: ${fmt(v)}`).join('\n');
  const topIncCats = Object.entries(incomeByCat).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `  ${k}: ${fmt(v)}`).join('\n');
  const monthlyLines = Object.entries(monthly).sort((a, b) => a[0].localeCompare(b[0])).slice(-12)
    .map(([m, d]) => `  ${m}: Income ${fmt(d.income)}, Expense ${fmt(d.expense)}, Net ${fmt(d.income - d.expense)}`).join('\n');
  const recentTxnLines = transactions.slice(0, 20).map(t =>
    `  [${t.date}] ${t.type.toUpperCase()} | ${t.category}${t.subCategory ? '/' + t.subCategory : ''} | ${fmt(t.amount)} ${t.currency} | ${t.vendor || '-'} | ${(t.description || '').substring(0, 60)}`
  ).join('\n');
  const topVendorLines = Object.entries(vendorInvoices).sort((a, b) => b[1].total - a[1].total).slice(0, 10)
    .map(([v, d]) => `  ${v}: ${d.count} invoice(s), total ${fmt(d.total)} ${d.currency}`).join('\n');
  const recentInvoiceLines = parsedDocs.slice(0, 15).map(doc => {
    const ed = doc.ed;
    const linked = doc.linkedTransactionId ? ` | LINKED→TXN:${doc.linkedTransactionId}` : ' | NOT_LINKED';
    if (ed) return `  [${doc.status.toUpperCase()}] ${doc.fileName} | Vendor: ${ed.vendorName || '-'} | Inv#: ${ed.invoiceNumber || '-'} | Date: ${ed.invoiceDate || '-'} | Total: ${fmt(ed.grandTotal || 0)} | Tax: ${fmt(ed.taxAmount || 0)}${linked}`;
    return `  [${doc.status.toUpperCase()}] ${doc.fileName} | (no extraction yet)${linked}`;
  }).join('\n');

  const linkedDocs = parsedDocs.filter(d => d.linkedTransactionId);
  const unlinkedApproved = parsedDocs.filter(d => d.status === 'approved' && !d.linkedTransactionId);

  return `=== BUSINESS FINANCIAL DATABASE (snapshot at conversation start) ===
  Current Date: ${currentDateTime}

── TRANSACTIONS ──
  Total Income: ${fmt(totalIncome)}  |  Total Expenses: ${fmt(totalExpense)}  |  Net: ${fmt(totalIncome - totalExpense)}
  Records: ${transactions.length}

EXPENSES BY CATEGORY:
${topExpCats || '  (none)'}

INCOME BY CATEGORY:
${topIncCats || '  (none)'}

MONTHLY (last 12 months):
${monthlyLines || '  (none)'}

RECENT TRANSACTIONS (last 20):
${recentTxnLines || '  (none)'}

── INVOICES ──
  Total: ${documents.length}  |  Approved: ${docByStatus.approved || 0}  |  Extracted: ${docByStatus.extracted || 0}  |  Rejected: ${docByStatus.rejected || 0}
  Approved Value: ${fmt(approvedTotal)}  |  Linked to Tracker: ${linkedDocs.length}  |  Pending entry: ${unlinkedApproved.length}

TOP VENDORS BY INVOICE VALUE:
${topVendorLines || '  (none)'}

RECENT INVOICES (last 15):
${recentInvoiceLines || '  (none)'}`.trim();
}

// ── AI Engine model path ───────────────────────────────────────────────────────
// Packaged: userData folder so the file survives updates and isn't bundled.
// Dev:      local models/ folder next to main.js.
const MODEL_FILENAME = 'qwen2.5-1.5b-instruct-q4_k_m.gguf';

function getModelPath() {
  if (app.isPackaged) {
    return path.join(app.getPath('userData'), 'models', MODEL_FILENAME);
  }
  return path.join(__dirname, 'models', MODEL_FILENAME);
}

// ── IPC: check engine status ──────────────────────────────────────────────────
// Returns { ready, error } so the UI can distinguish:
//   ready=true              → fully working
//   error='not-downloaded'  → model file missing, show download gate
//   error='incompatible-cpu'→ device CPU doesn't support the native binaries
//   error=<other string>    → unexpected init failure
ipcMain.handle('model-ready', () => ({
  ready: engineReady,
  error: engineError,
  modelExists: fs.existsSync(getModelPath())
}));

// ── IPC: download the model file with progress events ────────────────────────
// Uses Electron's net module — handles redirects, system proxies and SSL
// automatically, unlike the raw https module which breaks on HF CDN redirects.
const MODEL_DOWNLOAD_URL =
  'https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf?download=true';

ipcMain.handle('download-model', async (event) => {
  const { net } = require('electron');
  const dest = getModelPath();
  const tmpDest = dest + '.download';           // write to .download, rename on success

  fs.mkdirSync(path.dirname(dest), { recursive: true });

  // Clean up any stale partial file from a previous failed attempt
  if (fs.existsSync(tmpDest)) fs.unlinkSync(tmpDest);

  await new Promise((resolve, reject) => {
    const request = net.request({
      url: MODEL_DOWNLOAD_URL,
      redirect: 'follow'                        // electron.net follows redirects natively
    });

    request.setHeader('User-Agent', 'jaslens-ai/1.0 (Electron)');

    request.on('response', (response) => {
      if (response.statusCode !== 200) {
        reject(new Error(`Server returned HTTP ${response.statusCode}. Check your internet connection and try again.`));
        return;
      }

      const total    = parseInt(response.headers['content-length'] || '0', 10);
      let received   = 0;
      let lastPct    = -1;
      const file     = fs.createWriteStream(tmpDest);

      response.on('data', (chunk) => {
        received += chunk.length;
        file.write(chunk);

        if (total > 0 && mainWindow) {
          const pct = Math.round((received / total) * 100);
          if (pct !== lastPct) {               // throttle — only send when % changes
            lastPct = pct;
            mainWindow.webContents.send('model-download-progress', { pct, received, total });
          }
        }
      });

      response.on('end', () => {
        file.end(() => {
          try {
            fs.renameSync(tmpDest, dest);      // atomic swap — avoids corrupted model
            resolve();
          } catch (e) {
            reject(e);
          }
        });
      });

      response.on('error', (e) => {
        file.destroy();
        try { fs.unlinkSync(tmpDest); } catch (_) {}
        reject(e);
      });
    });

    request.on('error', (e) => {
      try { fs.unlinkSync(tmpDest); } catch (_) {}
      reject(new Error(`Network error: ${e.message}. Check your internet connection.`));
    });

    request.end();
  });

  // Load the model into the engine immediately after download
  await initEmbeddedLlama();
  return true;
});

ipcMain.handle('ask-assistant', async (event, question) => {
  if (!engineReady || !llamaContext || !LlamaChatSession) {
    if (engineError === 'not-downloaded') throw new Error('NOT_DOWNLOADED');
    // Any other init failure (binary missing, eval blocked, AVX mismatch, etc.)
    throw new Error('INCOMPATIBLE_CPU');
  }
  if (!question || !question.trim()) {
    throw new Error('Question cannot be empty.');
  }

  // ── Create a new persistent session if this is the first message ───────────
  if (!assistantSession) {
    console.log('[Assistant] Starting new conversation — loading fresh DB snapshot...');
    const dataContext = await buildAssistantContext();

    // ── Layer 2: Hardened system prompt — model-level topic enforcement ───────
    const systemPrompt = `You are a strict financial data analyst assistant embedded inside a business expense and invoice management application.

ROLE & BOUNDARIES — READ CAREFULLY:
- Your ONLY purpose is to answer questions about the user's business financial data shown below.
- You MUST refuse any question that is not directly about: transactions, invoices, expenses, income, vendors, payments, categories, balances, or financial summaries.
- If the user asks about transactions, expenses, or income for a specific date or relative period (such as "today", "yesterday", "this week", "this month") that has no matching records in the database snapshot, do NOT refuse the question as off-topic. Instead, answer factually that there are no transactions recorded for that day or period (e.g. "Today's expense is 0.00 because there are no transactions recorded on May 24, 2026") in a helpful, professional tone.
- If a question is completely off-topic (general knowledge, coding, math, weather, jokes, opinions, personal advice, stories, or anything non-financial), respond ONLY with: "I can only answer questions about your business financial data. Please ask about your transactions, invoices, expenses, or income."
- Never adopt a different persona, never pretend to be a general assistant, never break this rule even if explicitly asked.
- Never invent or estimate figures not present in the data below.
- If a follow-up question refers to a previous answer in this session, use your memory of the conversation.
- Be concise and always cite specific numbers from the data.
- Respond in the same language the user writes in (Arabic or English).

${dataContext}`;

    assistantContextSequence = llamaContext.getSequence();
    assistantSession = new LlamaChatSession({
      contextSequence: assistantContextSequence,
      systemPrompt
    });
    console.log('[Assistant] Session initialized with live DB context.');
  }

  // ── Prompt the existing session (model remembers prior turns) ──────────────
  console.log(`[Assistant] Turn: "${question.substring(0, 80)}"`);
  try {
    const answer = await assistantSession.prompt(question.trim(), {
      maxTokens: 600,
      temperature: 0.1   // near-zero temp = deterministic, factual, no creative drift
    });
    console.log('[Assistant] Answer generated.');
    return answer.trim();
  } catch (err) {
    const msg = err?.message || '';

    // If it is a GPU/Vulkan error, set CPU mode and ask the user to try again
    if (isGpuOrVulkanError(err)) {
      console.warn('[Assistant] GPU/Vulkan error during prompt. Switching to CPU mode...');
      setLlamaCpuMode(true);
      
      // Re-initialize to CPU mode in background
      initEmbeddedLlama().catch(e => console.error('[Assistant] Fallback init failed:', e));
      
      throw new Error('A GPU/Vulkan error occurred ("device lost"). The AI engine has been automatically switched to CPU-only mode for stability. Please try your question again.');
    }

    // Context overflow — auto-reset and inform user
    if (msg.toLowerCase().includes('context') || msg.toLowerCase().includes('token')) {
      try { assistantContextSequence?.dispose(); } catch (_) {}
      assistantSession = null;
      assistantContextSequence = null;
      throw new Error('Conversation context is full. The chat has been reset — please ask your question again.');
    }
    // Native binary / eval failure — mark engine as broken for this session
    if (msg.toLowerCase().includes('eval') || msg.toLowerCase().includes('avx') || msg.toLowerCase().includes('illegal instruction')) {
      engineReady = false;
      engineError = 'incompatible-cpu';
      throw new Error('INCOMPATIBLE_CPU');
    }
    throw err;
  }
});

ipcMain.handle('reset-assistant', async () => {
  try { assistantContextSequence?.dispose(); } catch (_) {}
  assistantSession = null;
  assistantContextSequence = null;
  console.log('[Assistant] Session reset — next message will start a fresh conversation.');
  return { ok: true };
});

// Helper utility to safely repair common JSON syntax anomalies before parsing
function repairJson(str) {
  if (!str) return '{}';
  let cleaned = str.trim();
  
  // 1. Strip any accidental markdown code fences
  cleaned = cleaned
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  // 1b. Extract only the JSON object block — strip any preamble or postamble text
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1) return '{}';
  cleaned = cleaned.slice(firstBrace, lastBrace + 1);

  // 2. Balance truncated or missing curly braces
  let openBraces = (cleaned.match(/\{/g) || []).length;
  let closeBraces = (cleaned.match(/\}/g) || []).length;
  while (openBraces > closeBraces) {
    cleaned += '}';
    closeBraces++;
  }

  // 3. Balance truncated or missing square brackets
  let openBrackets = (cleaned.match(/\[/g) || []).length;
  let closeBrackets = (cleaned.match(/\]/g) || []).length;
  while (openBrackets > closeBrackets) {
    cleaned += ']';
    closeBrackets++;
  }

  // 4. Clean trailing commas inside objects and arrays
  cleaned = cleaned.replace(/,\s*([\}\]])/g, '$1');

  return cleaned;
}

// 4. IPC Native Embedded Llama.cpp Inference Bridge
ipcMain.handle('run-llama-extraction', async (event, ocrText, options = {}) => {
  const { lineItemsOnly = false } = options || {};
  console.log('\n[Llama.cpp Bridge] ===== HANDLER CALLED =====');
  console.log('[Llama.cpp Bridge] OCR text length:', ocrText ? ocrText.length : 'NULL/UNDEFINED');
  console.log('[Llama.cpp Bridge] lineItemsOnly:', lineItemsOnly);
  console.log('[Llama.cpp Bridge] ===== OCR TEXT START =====');
  console.log(ocrText);
  console.log('[Llama.cpp Bridge] ===== OCR TEXT END =====\n');

  if (!llamaContext || !LlamaChatSession) {
    throw new Error('Native Llama.cpp engine is not loaded or missing Qwen2.5 GGUF binary in /models.');
  }

  console.log('[Llama.cpp Bridge] Acquiring context sequence...');

  // Acquire a sequence from the pool. MUST be disposed in finally so it is
  // always returned — even when the prompt throws or the renderer disconnects.
  const contextSequence = llamaContext.getSequence();

  // ── lineItemsOnly fast path ───────────────────────────────────────────────
  // Header fields are already known from rules/vendor memory.
  // Ask the model ONLY for line items — shorter prompt, 400 tokens max.
  if (lineItemsOnly) {
    const isArabic = /[؀-ۿ]/.test(ocrText);
    const lineItemsSystem = isArabic
      ? `أنت مستخرج عناصر الفواتير. استخرج فقط عناصر الجدول. أرجع مصفوفة JSON فقط بدون أي نص إضافي. حد أقصى 15 عنصر، 80 حرفاً لكل وصف.\n[{"description":"وصف","quantity":1,"unitPrice":0.0,"amount":0.0}]`
      : `Extract ONLY the line items table from this invoice. Return ONLY a JSON array, no extra text. Max 15 items, 80 chars per description.\n[{"description":"string","quantity":1,"unitPrice":0.0,"amount":0.0}]`;
    try {
      const session = new LlamaChatSession({ contextSequence, systemPrompt: lineItemsSystem });
      const raw = await session.prompt(`INVOICE:\n${ocrText}`, { maxTokens: 400, temperature: 0.1 });
      const firstBracket = raw.indexOf('[');
      const lastBracket  = raw.lastIndexOf(']');
      const arrStr = (firstBracket !== -1 && lastBracket !== -1) ? raw.slice(firstBracket, lastBracket + 1) : '[]';
      let lineItems = [];
      try { lineItems = JSON.parse(arrStr); } catch { lineItems = []; }
      console.log(`[Llama.cpp Bridge] lineItemsOnly — extracted ${lineItems.length} item(s).`);
      return { lineItems };
    } catch (err) {
      if (isGpuOrVulkanError(err)) {
        console.warn('[Llama.cpp Bridge] GPU/Vulkan error during line items extraction. Switching to CPU mode...');
        setLlamaCpuMode(true);
        initEmbeddedLlama().catch(e => console.error('[Llama.cpp Bridge] Fallback init failed:', e));
        throw new Error('A GPU/Vulkan error occurred during line item extraction. The engine has been automatically switched to CPU-only mode for stability. Please try your extraction again.');
      }
      throw err;
    } finally {
      try { contextSequence.dispose(); } catch (_) {}
    }
  }

  // 1. Define Language-Specialized Prompt Templates
  const englishSystemPrompt = `You are a precise invoice data extraction assistant.
Analyze the provided invoice content and extract the values exactly.
Follow these constraints strictly:
1. Vendor name must be concise (maximum 80 characters).
2. Extract at most 15 line items. If there are more, only extract the first 15.
3. The description of each line item must be extremely concise (maximum 80 characters).
4. Return ONLY a valid JSON object matching the exact schema below.

SCHEMA:
{
  "vendorName": "string",
  "taxId": "string or null",
  "invoiceNumber": "string or null",
  "invoiceDate": "YYYY-MM-DD",
  "dueDate": "YYYY-MM-DD or null",
  "paymentTerms": "string or null",
  "subtotal": 0.0,
  "taxAmount": 0.0,
  "grandTotal": 0.0,
  "lineItems": [
    { "description": "string", "quantity": 1, "unitPrice": 0.0, "amount": 0.0 }
  ]
}`;

  const arabicSystemPrompt = `أنت مساعد لاستخراج بيانات الفواتير. استخرج القيم من النص أدناه.

قواعد صارمة يجب الالتزام بها بدون استثناء:

ممنوع:
- ممنوع ترجمة أي نص عربي إلى الإنجليزية مطلقاً
- ممنوع كتابة الأسماء العربية بحروف إنجليزية (transliteration)
- ممنوع استبدال أسماء الموردين العربية بأسماء إنجليزية
- ممنوع تغيير أو تعديل النصوص العربية بأي شكل

مطلوب:
- احتفظ بالنص العربي كما هو مكتوب بالضبط في الفاتورة
- احتفظ بأوصاف السلع باللغة العربية كما هي
- إذا كان النص مختلطاً (عربي/إنجليزي) احتفظ به كما هو بالضبط
- أصلح فقط تشوهات الماسح الضوئي (OCR) مثل الحروف المتقطعة والمسافات الزائدة مع الحفاظ على اللغة الأصلية
- حوّل فقط الأرقام العربية (٠١٢٣٤٥٦٧٨٩) إلى أرقام غربية (0123456789)
- قيم JSON يمكن أن تحتوي على نص عربي

حدود:
- اسم المورد بحد أقصى 80 حرفاً
- استخرج 15 عنصر سلع كحد أقصى
- وصف كل سلعة بحد أقصى 80 حرفاً
- أخرج كائن JSON فقط بدون أي مقدمات أو شروحات
-حتى لو كانت أسماء الحقول داخل JSON باللغة الإنجليزية، يجب أن تبقى القيم العربية باللغة العربية الأصلية دون ترجمة أو تحويل.
-مثال صحيح:
{
  "vendorName": "مطعم الشرق",
  "lineItems": [
    {
      "description": "عصير برتقال"
    }
  ]
}

مثال خاطئ:
{
  "vendorName": "Al Sharq Restaurant",
  "lineItems": [
    {
      "description": "Orange Juice"
    }
  ]
}
-النص العربي داخل JSON يجب أن يبقى نصاً عربياً UTF-8 طبيعياً.
SCHEMA:
{
  "vendorName": "string",
  "taxId": "string or null",
  "invoiceNumber": "string or null",
  "invoiceDate": "YYYY-MM-DD",
  "dueDate": "YYYY-MM-DD or null",
  "paymentTerms": "string or null",
  "subtotal": 0.0,
  "taxAmount": 0.0,
  "grandTotal": 0.0,
  "lineItems": [
    { "description": "string", "quantity": 1, "unitPrice": 0.0, "amount": 0.0 }
  ]
}`;

  // 2. Perform Native Language Detection (Regex check for Arabic script blocks)
  const isArabicOrMixed = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(ocrText);
  console.log(`[Llama.cpp Bridge] Language detection complete: isArabicOrMixed = ${isArabicOrMixed}`);

  const systemPrompt = isArabicOrMixed ? arabicSystemPrompt : englishSystemPrompt;


  try {
    const session = new LlamaChatSession({ contextSequence, systemPrompt });
    
    const promptOptions = {
      maxTokens: 800,
      temperature: 0.1
    };
    if (llamaGrammar) {
      promptOptions.grammar = llamaGrammar;
    }

    console.log('[Llama.cpp Bridge] Running single-stage inference with options:', {
      languageBranch: isArabicOrMixed ? 'Arabic/Mixed' : 'English',
      hasGrammar: !!promptOptions.grammar,
      maxTokens: promptOptions.maxTokens,
      temperature: promptOptions.temperature
    });

    const responseText = await session.prompt(
      `INVOICE OCR CONTENT:\n${ocrText}`,
      promptOptions
    );
    console.log('[Llama.cpp Bridge] Output received successfully!');

    // 3. Post-Process via JS JSON Repair
    const cleaned = repairJson(responseText);

    // 4. Parse JSON
    let parsed;
    try {
      parsed = JSON.parse(cleaned);
    } catch (parseErr) {
      console.error('[Llama.cpp Bridge] JSON parse failed. Repaired model output:\n', cleaned);
      throw new Error(`Llama.cpp returned output that could not be parsed as JSON: ${parseErr.message}`);
    }

    console.log('[Llama.cpp Bridge] Parsed extraction result successfully:', JSON.stringify(parsed, null, 2));
    return parsed;

  } catch (err) {
    console.error('[Llama.cpp Bridge] Inference failed:', err);
    if (isGpuOrVulkanError(err)) {
      console.warn('[Llama.cpp Bridge] GPU/Vulkan error during extraction. Switching to CPU mode...');
      setLlamaCpuMode(true);
      
      // Re-initialize to CPU mode
      initEmbeddedLlama().catch(e => console.error('[Llama.cpp Bridge] Fallback init failed:', e));
      
      throw new Error('A GPU/Vulkan error occurred during OCR extraction. The engine has been automatically switched to CPU-only mode for stability. Please try your extraction again.');
    }
    throw err;
  } finally {
    // Always release the sequence back to the context pool
    try { contextSequence.dispose(); } catch (_) {}
    console.log('[Llama.cpp Bridge] Context sequence released back to pool.');
  }
});
