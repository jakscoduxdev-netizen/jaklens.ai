// preload.js (Secure IPC Bridge)
const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getDocuments: () => ipcRenderer.invoke('get-documents'),
  saveDocument: (doc) => ipcRenderer.invoke('save-document', doc),
  deleteDocument: (id) => ipcRenderer.invoke('delete-document', id),
  runNativeLlamaExtraction: (ocrText) => ipcRenderer.invoke('run-llama-extraction', ocrText),
  // Get absolute file path from a File object (Electron only)
  getFilePath: (file) => webUtils.getPathForFile(file),
  // Lazily read a file from disk and return its base64 string for preview
  readFileBase64: (filePath) => ipcRenderer.invoke('read-file-base64', filePath),
  // Vendor intelligence
  saveVendor: (profile) => ipcRenderer.invoke('save-vendor', profile),
  searchVendor: (name) => ipcRenderer.invoke('search-vendor', name),
  getCorrections: (vendorName) => ipcRenderer.invoke('get-corrections', vendorName),
  saveCorrection: (correction) => ipcRenderer.invoke('save-correction', correction),
  // Transactions
  getTransactions: (filters) => ipcRenderer.invoke('get-transactions', filters),
  saveTransaction: (txn) => ipcRenderer.invoke('save-transaction', txn),
  deleteTransaction: (id) => ipcRenderer.invoke('delete-transaction', id),
  getTransactionSummary: () => ipcRenderer.invoke('get-transaction-summary'),
  // Categories
  getCategories: (type) => ipcRenderer.invoke('get-categories', type),
  saveCategory: (cat) => ipcRenderer.invoke('save-category', cat),
  // AI Financial Assistant
  askAssistant: (question) => ipcRenderer.invoke('ask-assistant', question),
  resetAssistant: () => ipcRenderer.invoke('reset-assistant'),
  // Reset — wipe every table in the database
  clearAllData: () => ipcRenderer.invoke('clear-all-data'),
  // Demo data
  deleteDemoData: () => ipcRenderer.invoke('delete-demo-data'),
  deleteDemoDocuments: () => ipcRenderer.invoke('delete-demo-documents'),
  // Excel export
  exportInvoicesExcel: (docs) => ipcRenderer.invoke('export-invoices-excel', docs),
  exportTransactionsExcel: (txns) => ipcRenderer.invoke('export-transactions-excel', txns),
  // Native safe alerts/confirms to cure focus-loss bugs
  alertSync: (message) => ipcRenderer.sendSync('show-alert-sync', message),
  confirmSync: (message) => ipcRenderer.sendSync('show-confirm-sync', message),
  refocusWindow: () => ipcRenderer.send('refocus-window'),
  // AI Engine — on-demand install
  modelReady:              ()   => ipcRenderer.invoke('model-ready'),
  downloadModel:           ()   => ipcRenderer.invoke('download-model'),
  onModelDownloadProgress: (cb) => ipcRenderer.on('model-download-progress', (_e, data) => cb(data))
});
