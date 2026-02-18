export enum AccountType {
  ASSET = 'Ativo',
  LIABILITY = 'Passivo',
  EQUITY = 'Patrimônio Líquido',
  REVENUE = 'Receita',
  EXPENSE = 'Despesa'
}

export enum AccountNature {
  DEBIT = 'Devedora',
  CREDIT = 'Credora'
}

export interface Account {
  id: string;
  accountNumber: string; // New field: Manual unique number (Reduzida)
  code: string; // Hierarchical code (e.g., 1.1.01)
  name: string;
  type: AccountType;
  nature: AccountNature;
  parentId: string | null;
  level: number;
  isAnalytical: boolean; // true if it accepts transactions, false if it's a group
}

export interface CostCenter {
  id: string;
  name: string;
  code: string;
}

export interface StandardEntry {
  id: string;
  name: string;
  description: string;
  debitAccountId: string;
  creditAccountId: string;
  defaultAmount?: number;
}

export interface Budget {
  id: string;
  accountId: string;
  month: number; // 0-11
  year: number;
  amount: number;
}

export interface Transaction {
  id: string;
  date: string; // ISO Date YYYY-MM-DD
  description: string;
  amount: number;
  debitAccountId: string;
  creditAccountId: string;
  costCenterId?: string; // New optional field
  batchId?: string; // To group split transactions
  isRecurring: boolean;
  createdAt: string;
}

export interface BalanceReportItem {
  account: Account;
  initialBalance: number;
  totalDebit: number;
  totalCredit: number;
  finalBalance: number;
}