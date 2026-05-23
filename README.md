# AetherDocs - AI Document Processing MVP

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

## Tech Stack
- **Framework**: Angular 21 (Standalone Components)
- **Styling**: Tailwind CSS v4
- **PDF Engine**: pdfjs-dist
- **AI Engine**: Ollama API (Local Client-Side)
