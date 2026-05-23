import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'dashboard',
    pathMatch: 'full'
  },
  {
    path: 'dashboard',
    loadComponent: () => import('./features/dashboard/dashboard.component').then(m => m.DashboardComponent)
  },
  {
    path: 'assistant',
    loadComponent: () => import('./features/assistant/assistant.component').then(m => m.AssistantComponent)
  },
  {
    path: 'expenses',
    loadComponent: () => import('./features/transactions/transaction-page.component').then(m => m.TransactionPageComponent),
    data: { type: 'expense' }
  },
  {
    path: 'income',
    loadComponent: () => import('./features/transactions/transaction-page.component').then(m => m.TransactionPageComponent),
    data: { type: 'income' }
  },
  {
    path: 'documents',
    loadComponent: () => import('./features/documents/document-list.component').then(m => m.DocumentListComponent)
  },
  {
    path: 'documents/:id',
    loadComponent: () => import('./features/detail/document-detail.component').then(m => m.DocumentDetailComponent)
  },
  {
    path: 'upload',
    loadComponent: () => import('./features/upload/document-upload.component').then(m => m.DocumentUploadComponent)
  },
  {
    path: '**',
    redirectTo: 'dashboard'
  }
];
