const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  printReceipt: (payload) => ipcRenderer.invoke('print-receipt', payload),
  printReceiptDocument: (payload) => ipcRenderer.invoke('print-receipt-document', payload),
  printEscPos: (payload) => ipcRenderer.invoke('print-escpos', payload),
  saveReceiptPdf: (payload) => ipcRenderer.invoke('save-receipt-pdf', payload),
  listPrinters: () => ipcRenderer.invoke('list-printers'),
  focusWindow: () => ipcRenderer.send('focus-main-window'),
  onWindowActivated: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('window-activated', listener);
    return () => ipcRenderer.removeListener('window-activated', listener);
  },
});
