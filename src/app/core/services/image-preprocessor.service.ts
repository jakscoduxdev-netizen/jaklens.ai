import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class ImagePreprocessorService {

  /**
   * Primary entrypoint: Preprocesses an uploaded image file, flattening shadows,
   * upscaling DPI, sharpening handwriting/text, and binarizing.
   * Returns both the optimized clean File and its raw Base64 data string.
   */
  async preprocessImage(file: File): Promise<{ file: File; base64: string }> {
    const startTime = performance.now();
    console.log(`[Preprocessor] Ingesting "${file.name}" for OCR preprocessing...`);

    // 1. Load File into Image element
    const img = await this.loadImage(file);
    let width = img.width;
    let height = img.height;

    // 2. DPI Normalization (Minimum size 1800px, capped at 2500px to safeguard browser memory)
    const minTarget = 1500;
    const maxTarget = 2000;
    let scale = 1.0;
    const minDim = Math.min(width, height);
    const maxDim = Math.max(width, height);

    if (minDim < minTarget) {
      scale = minTarget / minDim;
    }
    
    // Safety check: Don't exceed maximum target dimension
    if (maxDim * scale > maxTarget) {
      scale = maxTarget / maxDim;
    }

    const targetWidth = Math.round(width * scale);
    const targetHeight = Math.round(height * scale);

    console.log(`[Preprocessor] Resizing dimensions: ${width}x${height} -> ${targetWidth}x${targetHeight} (Scale: ${scale.toFixed(2)})`);

    // Create primary off-screen Canvas
    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d')!;
    
    // Enable high-quality image smoothing
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const imgData = ctx.getImageData(0, 0, targetWidth, targetHeight);
    const pixels = imgData.data;

    // 3. Grayscale Conversion (Luma Coefficients)
    const gray = new Uint8Array(targetWidth * targetHeight);
    for (let i = 0; i < pixels.length; i += 4) {
      const r = pixels[i];
      const g = pixels[i + 1];
      const b = pixels[i + 2];
      gray[i / 4] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    }

    // 4. Min-Max Contrast Stretching (Normalize contrast dynamic range to 0-255)
    let min = 255;
    let max = 0;
    for (let i = 0; i < gray.length; i++) {
      const val = gray[i];
      if (val < min) min = val;
      if (val > max) max = val;
    }
    const range = max - min;
    if (range > 0) {
      for (let i = 0; i < gray.length; i++) {
        gray[i] = Math.round(((gray[i] - min) / range) * 255);
      }
    }

    // 5. 3x3 Convolution Sharpening (Laplacian High-Pass Filter on grayscale array)
    const sharpened = new Uint8Array(targetWidth * targetHeight);
    const kernel = [
       0, -1,  0,
      -1,  5, -1,
       0, -1,  0
    ];

    for (let y = 1; y < targetHeight - 1; y++) {
      for (let x = 1; x < targetWidth - 1; x++) {
        let sum = 0;
        for (let ky = -1; ky <= 1; ky++) {
          for (let kx = -1; kx <= 1; kx++) {
            const pixelVal = gray[(y + ky) * targetWidth + (x + kx)];
            const kernelVal = kernel[(ky + 1) * 3 + (kx + 1)];
            sum += pixelVal * kernelVal;
          }
        }
        sharpened[y * targetWidth + x] = Math.min(255, Math.max(0, sum));
      }
    }

    // Copy boundaries to prevent edge artifacts
    for (let x = 0; x < targetWidth; x++) {
      sharpened[x] = gray[x];
      sharpened[(targetHeight - 1) * targetWidth + x] = gray[(targetHeight - 1) * targetWidth + x];
    }
    for (let y = 0; y < targetHeight; y++) {
      sharpened[y * targetWidth] = gray[y * targetWidth];
      sharpened[y * targetWidth + (targetWidth - 1)] = gray[y * targetWidth + (targetWidth - 1)];
    }

    // 6. Bradley-Roth Adaptive Binarization using Integral Image
    // Flat 12.5% local variance check within a 1/8th-width window
    const s = Math.round(targetWidth / 8);
    const t = 0.125; 
    const integral = new Int32Array(targetWidth * targetHeight);

    // Calculate integral image column sums
    for (let x = 0; x < targetWidth; x++) {
      let sum = 0;
      for (let y = 0; y < targetHeight; y++) {
        const idx = y * targetWidth + x;
        sum += sharpened[idx];
        integral[idx] = sum + (x > 0 ? integral[y * targetWidth + (x - 1)] : 0);
      }
    }

    // Apply local thresholding
    const binarized = new Uint8Array(targetWidth * targetHeight);
    for (let x = 0; x < targetWidth; x++) {
      for (let y = 0; y < targetHeight; y++) {
        const idx = y * targetWidth + x;
        
        const x1 = Math.max(0, x - Math.round(s / 2));
        const x2 = Math.min(targetWidth - 1, x + Math.round(s / 2));
        const y1 = Math.max(0, y - Math.round(s / 2));
        const y2 = Math.min(targetHeight - 1, y + Math.round(s / 2));
        
        const count = (x2 - x1 + 1) * (y2 - y1 + 1);
        
        // Sum calculation in O(1) time
        const sum = integral[y2 * targetWidth + x2] 
                  - (y1 > 0 ? integral[(y1 - 1) * targetWidth + x2] : 0)
                  - (x1 > 0 ? integral[y2 * targetWidth + (x1 - 1)] : 0)
                  + (x1 > 0 && y1 > 0 ? integral[(y1 - 1) * targetWidth + (x1 - 1)] : 0);
                  
        if (sharpened[idx] * count < sum * (1.0 - t)) {
          binarized[idx] = 0; // Black (Text/Ink)
        } else {
          binarized[idx] = 255; // White (Background)
        }
      }
    }

    // 7. Write clean binarized pixels back to canvas ImageData
    for (let i = 0; i < pixels.length; i += 4) {
      const idx = i / 4;
      const val = binarized[idx];
      pixels[i] = val;     // Red
      pixels[i + 1] = val; // Green
      pixels[i + 2] = val; // Blue
      pixels[i + 3] = 255; // Alpha
    }

    ctx.putImageData(imgData, 0, 0);

    // 8. Convert Canvas to processed File Blob and base64
    const processedBlob = await this.canvasToBlob(canvas, file.type || 'image/jpeg');
    const processedFile = new File([processedBlob], file.name, { type: file.type || 'image/jpeg' });
    const base64 = canvas.toDataURL(file.type || 'image/jpeg').split(',')[1] || '';

    const endTime = performance.now();
    console.log(`[Preprocessor] Success! Image binarized and sharpened in ${(endTime - startTime).toFixed(1)}ms`);

    return { file: processedFile, base64 };
  }

  /**
   * Helper: Promisified image loader from file
   */
  private loadImage(file: File): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = reader.result as string;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  /**
   * Helper: Promisified canvas to blob converter
   */
  private canvasToBlob(canvas: HTMLCanvasElement, mimeType: string): Promise<Blob> {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Canvas to blob conversion failed'));
        }
      }, mimeType, 0.9); // Maintain 90% compression quality
    });
  }
}
