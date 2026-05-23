export type TransactionType = 'expense' | 'income';
export type TransactionSource = 'manual' | 'ocr' | 'excel';
export type TransactionStatus = 'pending' | 'confirmed';

export interface Transaction {
  id: string;
  type: TransactionType;
  category: string;
  subCategory?: string;
  amount: number;
  currency: string;
  date: string;
  description: string;
  vendor?: string;
  referenceNo?: string;
  taxAmount?: number;
  source: TransactionSource;
  attachmentPath?: string;
  status: TransactionStatus;
  tags?: string[];
  createdAt: string;
  auditLogs: TransactionLog[];
  linkedDocumentId?: string; // Set when transaction was created from an OCR invoice
}

export interface TransactionLog {
  id: string;
  timestamp: string;
  action: string;
  notes?: string;
}

export interface Category {
  id: string;
  type: TransactionType;
  name: string;
  subCategories: string[];
  color: string;
  icon: string;
}

export interface TransactionSummary {
  type: TransactionType;
  category: string;
  total: number;
  count: number;
}

// Default categories seeded on first load
export const DEFAULT_EXPENSE_CATEGORIES: Category[] = [
  { id: 'exp_rent',       type: 'expense', name: 'Rent & Utilities',  subCategories: ['Office Rent', 'Electricity', 'Water', 'Internet'],             color: '#f87171', icon: 'building' },
  { id: 'exp_salaries',   type: 'expense', name: 'Salaries',          subCategories: ['Full-time', 'Part-time', 'Freelancers', 'Benefits'],            color: '#fb923c', icon: 'users' },
  { id: 'exp_supplies',   type: 'expense', name: 'Office Supplies',   subCategories: ['Stationery', 'Equipment', 'Furniture'],                         color: '#facc15', icon: 'briefcase' },
  { id: 'exp_marketing',  type: 'expense', name: 'Marketing',         subCategories: ['Advertising', 'Social Media', 'Events', 'Print'],               color: '#a78bfa', icon: 'megaphone' },
  { id: 'exp_tech',       type: 'expense', name: 'Technology',        subCategories: ['Software Subscriptions', 'Hardware', 'Cloud Services'],         color: '#60a5fa', icon: 'cpu' },
  { id: 'exp_travel',     type: 'expense', name: 'Travel',            subCategories: ['Flights', 'Hotels', 'Transport', 'Meals'],                      color: '#34d399', icon: 'plane' },
  { id: 'exp_finance',    type: 'expense', name: 'Finance & Banking', subCategories: ['Bank Fees', 'Loan Payments', 'Interest', 'Tax Payments'],       color: '#f472b6', icon: 'bank' },
  { id: 'exp_maintenance',type: 'expense', name: 'Maintenance',       subCategories: ['Repairs', 'Cleaning', 'Security'],                              color: '#94a3b8', icon: 'wrench' },
  { id: 'exp_other',      type: 'expense', name: 'Other Expenses',    subCategories: [],                                                               color: '#64748b', icon: 'dots' },
];

export const DEFAULT_INCOME_CATEGORIES: Category[] = [
  { id: 'inc_sales',      type: 'income', name: 'Product Sales',      subCategories: ['Retail', 'Wholesale', 'Online'],                               color: '#34d399', icon: 'shopping-bag' },
  { id: 'inc_services',   type: 'income', name: 'Service Revenue',    subCategories: ['Consulting', 'Maintenance', 'Support', 'Training'],            color: '#60a5fa', icon: 'star' },
  { id: 'inc_consulting', type: 'income', name: 'Consulting Fees',    subCategories: ['Advisory', 'Project-Based', 'Retainer'],                       color: '#a78bfa', icon: 'chart' },
  { id: 'inc_rental',     type: 'income', name: 'Rental Income',      subCategories: ['Property', 'Equipment', 'Vehicles'],                           color: '#facc15', icon: 'key' },
  { id: 'inc_commission', type: 'income', name: 'Commission',         subCategories: ['Sales Commission', 'Referral', 'Agency'],                      color: '#fb923c', icon: 'percent' },
  { id: 'inc_refunds',    type: 'income', name: 'Refunds Received',   subCategories: ['Supplier Refunds', 'Tax Refunds'],                             color: '#f472b6', icon: 'refresh' },
  { id: 'inc_other',      type: 'income', name: 'Other Income',       subCategories: [],                                                              color: '#64748b', icon: 'dots' },
];

export const ALL_DEFAULT_CATEGORIES = [...DEFAULT_EXPENSE_CATEGORIES, ...DEFAULT_INCOME_CATEGORIES];
