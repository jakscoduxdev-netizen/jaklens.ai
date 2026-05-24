import { Component, OnInit, AfterViewChecked, ElementRef, ViewChild, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AiEngineService } from '../../core/services/ai-engine.service';
import { AiEngineGateComponent } from '../../shared/components/ai-engine-gate/ai-engine-gate.component';

interface ChatMessage {
  role: 'user' | 'assistant' | 'error' | 'off-topic';
  content: string;
  timestamp: Date;
}

const SUGGESTED_QUESTIONS = [
  'What is my total income and expenses this month?',
  'Which expense category costs the most?',
  'Show me the net balance for the last 3 months.',
  'Who are my top vendors by spending?',
  'What percentage of income goes to salaries?',
  'Which month had the highest expenses?',
  'Compare my income vs expenses by category.',
  'Are my expenses increasing or decreasing over time?',
];

@Component({
  selector: 'app-assistant',
  standalone: true,
  imports: [CommonModule, FormsModule, AiEngineGateComponent],
  template: `
    <!-- AI Engine not ready → show install gate -->
    <app-ai-engine-gate
      *ngIf="!aiEngine.isReady()"
      style="height: calc(100vh - 112px); display:flex; flex-direction:column;"
    ></app-ai-engine-gate>

    <div *ngIf="aiEngine.isReady()" class="flex flex-col animate-fade-in" style="height: calc(100vh - 112px)">

      <!-- Header -->
      <div class="flex items-center justify-between px-6 py-4 border-b border-slate-800/80 bg-slate-950/40 shrink-0">
        <div class="flex items-center space-x-3">
          <!-- AI avatar -->
          <div class="relative w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center shadow-[0_0_16px_rgba(99,102,241,0.4)]">
            <svg class="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
            </svg>
            <span class="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-slate-950"></span>
          </div>
          <div>
            <h2 class="text-sm font-bold text-white tracking-tight">Financial AI Assistant</h2>
            <p class="text-[10px] text-slate-500">
              Powered by Qwen2.5 ·
              <span *ngIf="sessionTurns === 0">Ask a question to start a new session</span>
              <span *ngIf="sessionTurns > 0" class="text-indigo-400">
                Session active · {{ sessionTurns }} turn{{ sessionTurns !== 1 ? 's' : '' }} · remembers full conversation
              </span>
            </p>
          </div>
        </div>
        <!-- New conversation / Clear -->
        <button
          *ngIf="messages.length"
          (click)="clearChat()"
          class="text-xs text-slate-500 hover:text-white transition-colors focus:outline-none flex items-center space-x-1.5 px-3 py-1.5 rounded-lg hover:bg-slate-800 border border-transparent hover:border-slate-700"
          title="Start a new conversation — reloads fresh data from your database"
        >
          <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          <span>New Conversation</span>
        </button>
      </div>

      <!-- Messages area -->
      <div
        #scrollContainer
        class="flex-1 overflow-y-auto px-6 py-5 space-y-5"
      >

        <!-- Welcome / empty state -->
        <div *ngIf="!messages.length" class="flex flex-col items-center justify-center h-full text-center py-10 space-y-6">
          <div class="w-16 h-16 rounded-2xl bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center shadow-[0_0_30px_rgba(99,102,241,0.3)]">
            <svg class="w-8 h-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
            </svg>
          </div>
          <div>
            <h3 class="text-base font-bold text-white mb-1">Ask me about your finances</h3>
            <p class="text-xs text-slate-500 max-w-sm leading-relaxed">
              I analyze your live transaction database and answer questions as your personal financial data analyst.
              I only use your actual data — no guessing.
            </p>
          </div>

          <!-- Suggested questions grid -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full max-w-xl mt-2">
            <button
              *ngFor="let q of suggestedQuestions"
              (click)="sendQuestion(q)"
              class="text-left px-4 py-3 rounded-xl glass-panel hover:border-indigo-500/30 hover:bg-indigo-500/5 text-xs text-slate-400 hover:text-slate-200 transition-all focus:outline-none"
            >
              {{ q }}
            </button>
          </div>
        </div>

        <!-- Message bubbles -->
        <div *ngFor="let msg of messages" class="flex" [class.justify-end]="msg.role === 'user'">

          <!-- Assistant / Error / Off-topic bubble -->
          <div *ngIf="msg.role !== 'user'" class="flex items-start space-x-3 max-w-[85%]">
            <div class="w-7 h-7 rounded-lg shrink-0 mt-0.5 flex items-center justify-center"
              [ngClass]="{
                'bg-rose-500/20':                        msg.role === 'error',
                'bg-amber-500/20':                       msg.role === 'off-topic',
                'bg-gradient-to-tr from-indigo-600 to-violet-500': msg.role === 'assistant'
              }"
            >
              <!-- Assistant icon -->
              <svg *ngIf="msg.role === 'assistant'" class="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
              </svg>
              <!-- Error icon -->
              <svg *ngIf="msg.role === 'error'" class="w-4 h-4 text-rose-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <!-- Off-topic / scope icon -->
              <svg *ngIf="msg.role === 'off-topic'" class="w-4 h-4 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
              </svg>
            </div>
            <div>
              <div
                class="px-4 py-3 rounded-2xl rounded-tl-sm text-xs leading-relaxed whitespace-pre-wrap"
                [ngClass]="{
                  'bg-rose-500/10 border border-rose-500/20 text-rose-300':    msg.role === 'error',
                  'bg-amber-500/10 border border-amber-500/20 text-amber-200': msg.role === 'off-topic',
                  'glass-panel text-slate-200':                                 msg.role === 'assistant'
                }"
              >{{ msg.content }}</div>
              <p class="text-[9px] mt-1 pl-1"
                [ngClass]="{
                  'text-amber-700': msg.role === 'off-topic',
                  'text-slate-600': msg.role !== 'off-topic'
                }"
              >
                <span *ngIf="msg.role === 'off-topic'">🔒 Out of scope · </span>
                {{ msg.timestamp | date:'HH:mm' }}
              </p>
            </div>
          </div>

          <!-- User bubble -->
          <div *ngIf="msg.role === 'user'" class="flex items-start space-x-3 max-w-[80%]">
            <div>
              <div class="px-4 py-3 rounded-2xl rounded-tr-sm text-xs bg-indigo-600/30 border border-indigo-500/30 text-indigo-100 leading-relaxed">
                {{ msg.content }}
              </div>
              <p class="text-[9px] text-slate-600 mt-1 text-right pr-1">{{ msg.timestamp | date:'HH:mm' }}</p>
            </div>
            <div class="w-7 h-7 rounded-lg shrink-0 mt-0.5 bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-300 font-bold text-[10px]">
              U
            </div>
          </div>

        </div>

        <!-- Thinking indicator -->
        <div *ngIf="isThinking" class="flex items-start space-x-3">
          <div class="w-7 h-7 rounded-lg shrink-0 bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center">
            <svg class="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
            </svg>
          </div>
          <div class="glass-panel px-4 py-3 rounded-2xl rounded-tl-sm flex items-center space-x-2">
            <span class="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce" style="animation-delay:0ms"></span>
            <span class="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce" style="animation-delay:150ms"></span>
            <span class="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce" style="animation-delay:300ms"></span>
            <span class="text-[10px] text-slate-500 ml-2">Analyzing your data...</span>
          </div>
        </div>

      </div>

      <!-- Input area -->
      <div class="shrink-0 px-6 py-4 border-t border-slate-800/80 bg-slate-950/30">
        <!-- Suggested chips (when chat has messages) -->
        <div *ngIf="messages.length" class="flex flex-wrap gap-1.5 mb-3">
          <button
            *ngFor="let q of suggestedQuestions.slice(0, 4)"
            (click)="sendQuestion(q)"
            [disabled]="isThinking"
            class="px-2.5 py-1 rounded-full text-[10px] border border-slate-700 text-slate-500 hover:text-white hover:border-indigo-500/50 hover:bg-indigo-500/5 transition-all focus:outline-none disabled:opacity-40"
          >{{ q }}</button>
        </div>

        <div class="flex items-end space-x-3">
          <textarea
            #inputBox
            [(ngModel)]="inputText"
            (keydown)="onKeyDown($event)"
            [disabled]="isThinking"
            placeholder="Ask anything about your finances... (Enter to send, Shift+Enter for new line)"
            rows="2"
            class="flex-1 px-4 py-3 text-xs rounded-xl glass-input resize-none leading-relaxed disabled:opacity-50"
          ></textarea>
          <button
            (click)="send()"
            [disabled]="isThinking || !inputText.trim()"
            [class]="isThinking || !inputText.trim()
              ? 'bg-slate-800 text-slate-600 cursor-not-allowed'
              : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-[0_0_15px_rgba(99,102,241,0.3)]'"
            class="p-3 rounded-xl transition-all focus:outline-none shrink-0 disabled:opacity-60"
          >
            <svg *ngIf="!isThinking" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
            </svg>
            <svg *ngIf="isThinking" class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
            </svg>
          </button>
        </div>
        <p class="text-[9px] text-slate-600 mt-2">
          <span *ngIf="sessionTurns > 0" class="text-indigo-500/70">💬 The assistant remembers this conversation — ask follow-up questions freely. · </span>
          Responses generated locally by Qwen2.5. Your data never leaves this device.
        </p>
      </div>

    </div>
  `
})
export class AssistantComponent implements OnInit, AfterViewChecked {

  @ViewChild('scrollContainer') private scrollContainer!: ElementRef;
  @ViewChild('inputBox') private inputBox!: ElementRef;

  messages: ChatMessage[] = [];
  inputText = '';
  isThinking = false;
  suggestedQuestions = SUGGESTED_QUESTIONS;

  /** Tracks how many user turns are in the active session */
  sessionTurns = 0;

  private shouldScroll = false;

  private get api(): any { return (window as any).electronAPI; }

  constructor(
    private cdr: ChangeDetectorRef,
    public aiEngine: AiEngineService
  ) {}

  ngOnInit(): void {
    this.aiEngine.check().then(() => this.cdr.detectChanges());
  }

  ngAfterViewChecked(): void {
    if (this.shouldScroll) {
      this.scrollToBottom();
      this.shouldScroll = false;
    }
  }

  onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.send();
    }
  }

  sendQuestion(q: string): void {
    this.inputText = q;
    this.send();
  }

  async send(): Promise<void> {
    const question = this.inputText.trim();
    if (!question || this.isThinking) return;

    this.inputText = '';
    this.isThinking = true;
    this.sessionTurns++;

    this.messages.push({ role: 'user', content: question, timestamp: new Date() });
    this.shouldScroll = true;
    this.cdr.detectChanges();

    try {
      if (!this.api?.askAssistant) {
        throw new Error('Assistant not available in this environment.');
      }
      const answer: string = await this.api.askAssistant(question);
      // Detect the canned off-topic refusal (starts with the Arabic line or the English guard)
      const isOffTopic = answer.startsWith('أنا مساعدك') || answer.startsWith("I'm your dedicated financial");
      this.messages.push({
        role: isOffTopic ? 'off-topic' : 'assistant',
        content: answer,
        timestamp: new Date()
      });
    } catch (err: any) {
      const msg = err?.message || 'Something went wrong. Please try again.';
      // Let the service update its state so the gate UI appears automatically
      if (msg === 'INCOMPATIBLE_CPU' || msg === 'NOT_DOWNLOADED') {
        this.aiEngine.handleIpcError(msg);
        this.sessionTurns = 0;
      } else {
        this.messages.push({ role: 'error', content: '⚠️ ' + msg, timestamp: new Date() });
        if (msg.includes('reset')) this.sessionTurns = 0;
      }
    } finally {
      this.isThinking = false;
      this.shouldScroll = true;
      this.cdr.detectChanges();
    }
  }

  async clearChat(): Promise<void> {
    // Reset the backend session so next message gets a fresh DB snapshot
    try { await this.api?.resetAssistant?.(); } catch (_) {}
    this.messages = [];
    this.sessionTurns = 0;
    this.cdr.detectChanges();
  }

  private scrollToBottom(): void {
    try {
      const el = this.scrollContainer?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    } catch (_) {}
  }
}
