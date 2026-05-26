# jaklens.ai - AI Document Processing MVP

A highly premium, enterprise-grade AI Document Ingestion platform. AetherDocs processes invoices, receipts, and documents entirely on your local machine using **Ollama**, ensuring 100% data privacy with zero cloud dependencies.

## Features

- **Local AI Extraction (On-Premises Mode)**: Processes documents entirely on your local hardware using `llama3` or `llama3.2-vision`.
- **Intelligent Routing**: Automatically analyzes file structures. Text-heavy PDFs are sent via text extraction; images and scanned PDFs are analyzed using Vision models.
- **Arabic & Multilingual Support**: Capable of reading global documents out-of-the-box.
- **Premium UI & Micro-Animations**: Features beautiful dynamic UI overlays like laser scanlines, custom Tailwind v4 designs, and highly detailed audit logs.

## Setup & Running the Application

### 1. Start the Front-End Application
Ensure you have Node.js and Angular CLI installed.

```bash
npm install
npm start
```
The application will launch on `http://localhost:4200/`.

### 2. Configure & Start Ollama (Required for Real AI Extraction)
AetherDocs runs inside a web browser. In order for the browser to be allowed to speak to your local Ollama port, you **must** start Ollama with CORS origins enabled.

#### On Windows (PowerShell):
Close any running instances of Ollama from your system tray, open PowerShell, and run:
```powershell
$env:OLLAMA_ORIGINS="*" ; ollama serve
```

#### On Mac/Linux (Bash):
```bash
OLLAMA_ORIGINS="*" ollama serve
```

### 3. Download the Required Models
Open a separate terminal and ensure you have pulled the required local models:

```bash
ollama pull llama3
# Recommended for Image Receipts (11GB):
ollama pull llama3.2-vision
```

## Troubleshooting
- **Demo Data Showing**: If you see simulated dummy data (like "SIMULATED-..." invoice numbers), the application fell back to a mock simulation because it could not connect to your local Ollama port. Check the **Audit Trail Log** tab to see exactly why the AI extraction failed.
- **Connection Refused**: Ensure you killed the background system-tray instance of Ollama before running the terminal command.
- <img width="630" height="365" alt="image-1779716259531" src="https://github.com/user-attachments/assets/904351d5-9c31-4209-a6f0-dc3a483a38fa" />
<img width="1912" height="946" alt="Pr_1" src="https://github.com/user-attachments/assets/fb043f4b-0760-46e2-a974-6e1aee40eab6" />
<img width="1917" height="886" alt="Pr_2" src="https://github.com/user-attachments/assets/eb23ef48-89ee-4478-8d31-54db9559c354" />
<img width="1918" height="926" alt="Pr_3" src="https://github.com/user-attachments/assets/2e014c72-9178-4093-9499-a878b1865f21" />
<img width="1887" height="947" alt="Pr_4" src="https://github.com/user-attachments/assets/f140ecd9-3de6-445f-aef1-bdeba641cc25" />



## Tech Stack
- **Framework**: Angular 21 (Standalone Components)
- **Styling**: Tailwind CSS v4
- **PDF Engine**: pdfjs-dist
- **AI Engine**: Ollama API (Local Client-Side)
