import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DocStatus } from '../../../core/models/document.model';

@Component({
  selector: 'app-status-badge',
  standalone: true,
  imports: [CommonModule],
  template: `
    <span 
      [class]="getBadgeClasses()" 
      class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border backdrop-blur-sm transition-all duration-300"
    >
      <span [class]="getDotClasses()" class="w-1.5 h-1.5 rounded-full mr-1.5"></span>
      {{ getStatusLabel() }}
    </span>
  `
})
export class StatusBadgeComponent {
  @Input() status: DocStatus = 'uploaded';

  getStatusLabel(): string {
    switch (this.status) {
      case 'uploaded': return 'Uploaded';
      case 'queued': return 'Queued';
      case 'processing': return 'Processing';
      case 'extracted': return 'AI Extracted';
      case 'approved': return 'Approved';
      case 'rejected': return 'Rejected';
      default: return this.status;
    }
  }

  getBadgeClasses(): string {
    switch (this.status) {
      case 'uploaded':
        return 'bg-blue-500/10 text-blue-400 border-blue-500/20 shadow-[0_0_8px_rgba(59,130,246,0.1)]';
      case 'queued':
        return 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20 shadow-[0_0_8px_rgba(99,102,241,0.1)] animate-pulse-slow';
      case 'processing':
        return 'bg-amber-500/10 text-amber-400 border-amber-500/20 shadow-[0_0_8px_rgba(245,158,11,0.1)] animate-pulse-slow';
      case 'extracted':
        return 'bg-violet-500/10 text-violet-400 border-violet-500/20 shadow-[0_0_8px_rgba(139,92,246,0.1)]';
      case 'approved':
        return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20 shadow-[0_0_8px_rgba(16,185,129,0.1)]';
      case 'rejected':
        return 'bg-rose-500/10 text-rose-400 border-rose-500/20 shadow-[0_0_8px_rgba(244,63,94,0.1)]';
      default:
        return 'bg-slate-500/10 text-slate-400 border-slate-500/20';
    }
  }

  getDotClasses(): string {
    switch (this.status) {
      case 'uploaded': return 'bg-blue-400';
      case 'queued': return 'bg-indigo-400 animate-pulse';
      case 'processing': return 'bg-amber-400 animate-ping';
      case 'extracted': return 'bg-violet-400';
      case 'approved': return 'bg-emerald-400';
      case 'rejected': return 'bg-rose-400';
      default: return 'bg-slate-400';
    }
  }
}
