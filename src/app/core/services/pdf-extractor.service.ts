import { Injectable } from '@angular/core';
import * as pdfjsLib from 'pdfjs-dist';
import { createWorker } from 'tesseract.js';
import { ImagePreprocessorService } from './image-preprocessor.service';

// ── Resolve base asset path for both Electron (file://) and browser (http://) ─
// In Electron with Angular hash routing, location.href looks like:
//   file:///C:/.../browser/index.html#/documents
// We MUST strip the hash fragment FIRST, then strip the trailing filename.
function resolveAssetsBase(): string {
  const isElectron = typeof window !== 'undefined' && !!(window as any).electronAPI;
  if (isElectron) {
    const pathOnly = window.location.href.split('#')[0];
    return pathOnly.replace(/[^/]*$/, '');   // e.g. file:///C:/.../browser/
  }
  return '';   // root-relative works fine on dev server
}

// ── PDF.js worker ─────────────────────────────────────────────────────────────
(function setPdfWorkerSrc() {
  const base = resolveAssetsBase();
  pdfjsLib.GlobalWorkerOptions.workerSrc = `${base}assets/pdf.worker.min.mjs`;
})();


@Injectable({
  providedIn: 'root'
})
export class PdfExtractorService {

  private ocrWorker: any = null;
  private ocrWorkerReady: Promise<any> | null = null;

  constructor(private preprocessor: ImagePreprocessorService) {
    this.ocrWorkerReady = this.initOcrWorker();
  }

  private async initOcrWorker(): Promise<any> {
    // ── All paths point to locally bundled assets — zero internet calls ────────
    // angular.json copies these from node_modules into assets/tessdata/ at build time.
    const base = resolveAssetsBase();
    const tessdataDir = `${base}assets/tessdata`;

    const worker = await createWorker('ara+eng', 1 /* OEM.LSTM_ONLY */, {
      workerPath: `${tessdataDir}/worker.min.js`,
      corePath:   `${tessdataDir}/tesseract-core-lstm.wasm.js`,
      langPath:   tessdataDir,
    });
    await worker.setParameters({
      tessedit_char_whitelist: '0123456789.,ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz٠١٢٣٤٥٦٧٨٩٫-%/$#@&*:;()[]{} \n\rءآأؤإئابةتثجحخدذرزسشصضطظعغفقكلمنهوىيًٌٍَُِّْ',
      load_system_dawg: '1',
      load_freq_dawg: '1',
      load_punc_dawg: '0',
      load_number_dawg: '0',
      tessedit_enable_doc_dict: '1'
    });
    this.ocrWorker = worker;
    console.log('[PdfExtractor] Tesseract worker initialized and ready for reuse.');
    return worker;
  }

  /**
   * Extracts text from a PDF file using pdfjs-dist.
   * Returns extracted text string (may be empty for scanned/image-only PDFs).
   */
  async extractTextFromPdf(file: File): Promise<string> {
    console.log(`[PdfExtractor] Starting text extraction from: "${file.name}" (${(file.size / 1024).toFixed(1)} KB)`);

    try {
      const arrayBuffer = await file.arrayBuffer();
      const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
      const pdfDoc = await loadingTask.promise;

      console.log(`[PdfExtractor] PDF loaded — ${pdfDoc.numPages} page(s) found`);

      const pageTexts: string[] = [];
      const totalPages = Math.min(pdfDoc.numPages, 15); // cap at 15 pages

      for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
        const page = await pdfDoc.getPage(pageNum);
        const textContent = await page.getTextContent();

        const pageText = textContent.items
          .map((item: any) => ('str' in item ? item.str : ''))
          .filter((s: string) => s.trim().length > 0)
          .join(' ')
          .replace(/\s{2,}/g, ' ')
          .trim();

        if (pageText) {
          pageTexts.push(pageText);
        }
      }

      const fullText = pageTexts.join('\n');
      console.log(`[PdfExtractor] Extracted ${fullText.length} characters of text from PDF`);

      if (fullText.trim().length === 0) {
        console.warn(`[PdfExtractor] No text found — this is likely a scanned/image-only PDF`);
      }

      // Cap at 8000 chars to keep LLM context manageable
      return fullText.substring(0, 8000);
    } catch (err: any) {
      console.error('[PdfExtractor] PDF text extraction failed:', err?.message || err);
      return '';
    }
  }

  /**
   * Converts any image or PDF file to a base64 data URL.
   * Used for sending to Ollama vision models (llama3.2-vision, llava, etc.)
   */
  async fileToBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        // Strip the data:...;base64, prefix — Ollama expects raw base64
        const base64 = result.split(',')[1] || '';
        console.log(`[PdfExtractor] Converted file to base64 (${base64.length} chars)`);
        resolve(base64);
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  /**
   * Main entry point — determines whether to extract text (PDF) or prepare base64 (image).
   * Returns: { text, base64, isImage, isPdf }
   */
  /**
   * Performs offline optical character recognition (OCR) using Tesseract.js in the browser.
   */
  async extractTextFromImage(file: File): Promise<string> {
    console.log(`[PdfExtractor] Reusing singleton Tesseract worker for OCR...`);
    const worker = await this.ocrWorkerReady;
    try {
      const objectUrl = URL.createObjectURL(file);
      const { data: { text } } = await worker.recognize(objectUrl);
      URL.revokeObjectURL(objectUrl);
      console.log(`[PdfExtractor] OCR completed — ${text.trim().length} chars extracted.`);
      return text;
    } catch (err) {
      console.error('[PdfExtractor] OCR failed:', err);
      return '';
    }
  }

  /**
   * Renders the specified page of a PDF onto a Canvas element at a high scale/resolution for maximum OCR quality.
   */
  async renderPdfPageToCanvas(file: File, pageNum: number = 1): Promise<HTMLCanvasElement> {
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
    const pdfDoc = await loadingTask.promise;
    const page = await pdfDoc.getPage(pageNum);

    const viewport = page.getViewport({ scale: 1.5 });

    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not obtain 2D canvas rendering context.');

    canvas.height = viewport.height;
    canvas.width = viewport.width;

    const renderContext = {
      canvasContext: context,
      viewport: viewport,
      canvas: canvas
    };

    await page.render(renderContext).promise;
    return canvas;
  }

  /**
   * Helper utility to convert an HTMLCanvasElement into a PNG Blob.
   */
  async canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to convert PDF canvas viewport to image blob.'));
      }, 'image/png');
    });
  }

  async analyzeFile(file: File): Promise<{
    text: string;
    base64: string;
    fileBase64: string;
    isImage: boolean;
    isPdf: boolean;
    isScannedPdf?: boolean;
  }> {
    const ext = file.name.toLowerCase().split('.').pop() || '';
    const allowedImageExts = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'tiff', 'jfif', 'heic', 'heif', 'svg'];
    const isPdf = file.type === 'application/pdf' || ext === 'pdf';
    const isImage = file.type.startsWith('image/') || allowedImageExts.includes(ext);
    const isElectron = typeof window !== 'undefined' && !!(window as any).electronAPI;

    // In Electron: skip heavy base64 conversion — file will be read lazily via IPC on View
    // In web mode: compute normally as fallback
    const fileBase64 = isElectron ? '' : await this.fileToBase64(file);

    if (isPdf) {
      const text = await this.extractTextFromPdf(file);
      // If the PDF had no extractable native text (scanned or non-copiable), render it and run local OCR binarization
      if (text.trim().length < 50) {
        console.warn(`[PdfExtractor] Scanned/non-copiable PDF detected — converting page to image for local OCR...`);
        try {
          const canvas = await this.renderPdfPageToCanvas(file, 1);
          const blob = await this.canvasToBlob(canvas);
          const ocrFile = new File([blob], 'page1.png', { type: 'image/png' });
          
          const preprocessed = await this.preprocessor.preprocessImage(ocrFile);
          const ocrText = await this.extractTextFromImage(preprocessed.file);
          
          console.log(`[PdfExtractor] Scanned PDF OCR extraction completed! Found ${ocrText.trim().length} characters.`);
          return { text: ocrText, base64: preprocessed.base64, fileBase64, isImage: false, isPdf: true, isScannedPdf: true };
        } catch (ocrErr) {
          console.error('[PdfExtractor] Failed to run local OCR on scanned PDF pages:', ocrErr);
          return { text: '', base64: fileBase64, fileBase64, isImage: false, isPdf: true, isScannedPdf: true };
        }
      }
      return { text, base64: '', fileBase64, isImage: false, isPdf: true, isScannedPdf: false };
    }

    if (isImage) {
      console.log('[PdfExtractor] Image detected — running canvas preprocessor and Tesseract OCR...');
      try {
        const result = await this.preprocessor.preprocessImage(file);
        const text = await this.extractTextFromImage(result.file);
        return { text, base64: result.base64, fileBase64, isImage: true, isPdf: false };
      } catch (err) {
        console.error('[PdfExtractor] Image preprocessor/OCR stage failed, falling back to raw image:', err);
        return { text: '', base64: fileBase64, fileBase64, isImage: true, isPdf: false };
      }
    }

    return { text: '', base64: '', fileBase64: '', isImage: false, isPdf: false };
  }
}
