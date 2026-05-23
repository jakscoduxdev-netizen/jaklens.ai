import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { DocumentService } from '../../core/services/document.service';
import { PdfExtractorService } from '../../core/services/pdf-extractor.service';
import { FileSizePipe } from '../../shared/pipes/file-size.pipe';

interface UploadQueueItem {
  id: string;
  name: string;
  size: number;
  progress: number;
  status: 'uploading' | 'completed' | 'failed';
  assignedDocId?: string;
  file: File; // Keep a reference to the real file for text extraction
}

@Component({
  selector: 'app-document-upload',
  standalone: true,
  imports: [CommonModule, RouterModule, FileSizePipe],
  templateUrl: './document-upload.component.html'
})
export class DocumentUploadComponent implements OnInit {
  public uploadQueue = signal<UploadQueueItem[]>([]);
  public isDragOver = false;

  constructor(
    private docService: DocumentService,
    private pdfExtractor: PdfExtractorService,
    private router: Router
  ) {}

  ngOnInit(): void {}

  // Drag over handler
  onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver = true;
  }

  // Drag leave handler
  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver = false;
  }

  // Drop handler
  onDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver = false;

    if (event.dataTransfer && event.dataTransfer.files.length > 0) {
      this.handleFiles(event.dataTransfer.files);
    }
  }

  // Input select handler
  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.handleFiles(input.files);
      input.value = ''; // Reset input selection
    }
  }

  // Batch process files
  private handleFiles(files: FileList): void {
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      
      const ext = file.name.toLowerCase().split('.').pop() || '';
      const allowedImageExts = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'tiff', 'jfif', 'heic', 'heif', 'svg'];
      const pdfTypes = ['application/pdf', 'application/x-pdf', 'application/acrobat', 'applications/vnd.pdf'];
      const isPdf = ext === 'pdf' || pdfTypes.includes(file.type);
      const isImage = file.type.startsWith('image/') || allowedImageExts.includes(ext);

      if (!isPdf && !isImage) {
        alert(`Ingestion Rejected: "${file.name}" is not a supported file format. Only PDF invoices or image files (${allowedImageExts.join(', ')}) are supported.`);
        continue;
      }

      const queueItem: UploadQueueItem = {
        id: 'q_' + Math.random().toString(36).substr(2, 9),
        name: file.name,
        size: file.size,
        progress: 0,
        status: 'uploading',
        file: file // Store real File reference
      };

      this.uploadQueue.update(queue => [queueItem, ...queue]);
      this.simulateUpload(queueItem);
    }
  }

  // Simulates file transmission progress then triggers real PDF extraction + upload
  private simulateUpload(item: UploadQueueItem): void {
    const intervalTime = 120; // ms
    const incrementStep = () => Math.floor(Math.random() * 15) + 5; // 5% to 20%
    
    const interval = setInterval(() => {
      const currentQueue = this.uploadQueue();
      const currentItem = currentQueue.find(q => q.id === item.id);
      
      if (!currentItem) {
        clearInterval(interval);
        return;
      }

      if (currentItem.progress >= 100) {
        clearInterval(interval);
        
        // Use analyzeFile() which handles both text PDFs and image/scanned files
        this.pdfExtractor.analyzeFile(currentItem.file).then(result => {
          console.log(`[Upload] File analysis complete — text: ${result.text.length} chars, isImage: ${result.isImage}, isPdf: ${result.isPdf}`);
          const api = (window as any).electronAPI;
          const filePath = api?.getFilePath ? (api.getFilePath(currentItem.file) || '') : '';
          this.docService.uploadDocument(currentItem.name, currentItem.size, result.text, result.base64, result.fileBase64, filePath).subscribe({
            next: (doc) => {
              this.uploadQueue.update(queue => 
                queue.map(q => q.id === item.id ? { ...q, progress: 100, status: 'completed', assignedDocId: doc.id } : q)
              );
              
              // Guide the user to the invoices & documents grid page
              this.router.navigate(['/documents']);
            },
            error: () => {
              this.uploadQueue.update(queue => 
                queue.map(q => q.id === item.id ? { ...q, status: 'failed' } : q)
              );
            }
          });
        });

      } else {
        const nextProgress = Math.min(currentItem.progress + incrementStep(), 100);
        this.uploadQueue.update(queue => 
          queue.map(q => q.id === item.id ? { ...q, progress: nextProgress } : q)
        );
      }
    }, intervalTime);
  }

  // Clear all completed uploads from history
  clearFinished(): void {
    this.uploadQueue.update(queue => queue.filter(q => q.status === 'uploading'));
  }
}

