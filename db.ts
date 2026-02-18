import Dexie, { Table } from 'dexie';
import { Account, Transaction, AccountType, AccountNature, CostCenter, StandardEntry, Budget } from './types';

// Initial data definition with manual Account Numbers
export const INITIAL_ACCOUNTS: Account[] = [
  // 1. ATIVO
  { id: '1', accountNumber: '1', code: '1', name: 'ATIVO', type: AccountType.ASSET, nature: AccountNature.DEBIT, parentId: null, level: 1, isAnalytical: false },
  { id: '11', accountNumber: '10', code: '1.1', name: 'Circulante', type: AccountType.ASSET, nature: AccountNature.DEBIT, parentId: '1', level: 2, isAnalytical: false },
  { id: '111', accountNumber: '100', code: '1.1.01', name: 'Caixa e Equivalentes', type: AccountType.ASSET, nature: AccountNature.DEBIT, parentId: '11', level: 3, isAnalytical: false },
  { id: '11101', accountNumber: '101', code: '1.1.01.01', name: 'Dinheiro em Carteira', type: AccountType.ASSET, nature: AccountNature.DEBIT, parentId: '111', level: 4, isAnalytical: true },
  { id: '11102', accountNumber: '102', code: '1.1.01.02', name: 'Conta Corrente Banco A', type: AccountType.ASSET, nature: AccountNature.DEBIT, parentId: '111', level: 4, isAnalytical: true },
  
  // 2. PASSIVO
  { id: '2', accountNumber: '2', code: '2', name: 'PASSIVO', type: AccountType.LIABILITY, nature: AccountNature.CREDIT, parentId: null, level: 1, isAnalytical: false },
  { id: '21', accountNumber: '20', code: '2.1', name: 'Circulante', type: AccountType.LIABILITY, nature: AccountNature.CREDIT, parentId: '2', level: 2, isAnalytical: false },
  { id: '211', accountNumber: '200', code: '2.1.01', name: 'Cartões de Crédito', type: AccountType.LIABILITY, nature: AccountNature.CREDIT, parentId: '21', level: 3, isAnalytical: false },
  { id: '21101', accountNumber: '201', code: '2.1.01.01', name: 'Fatura Cartão X', type: AccountType.LIABILITY, nature: AccountNature.CREDIT, parentId: '211', level: 4, isAnalytical: true },

  // 3. RECEITAS
  { id: '3', accountNumber: '3', code: '3', name: 'RECEITAS', type: AccountType.REVENUE, nature: AccountNature.CREDIT, parentId: null, level: 1, isAnalytical: false },
  { id: '31', accountNumber: '30', code: '3.1', name: 'Receitas Operacionais', type: AccountType.REVENUE, nature: AccountNature.CREDIT, parentId: '3', level: 2, isAnalytical: false },
  { id: '311', accountNumber: '300', code: '3.1.01', name: 'Salários e Remunerações', type: AccountType.REVENUE, nature: AccountNature.CREDIT, parentId: '31', level: 3, isAnalytical: true },

  // 4. DESPESAS
  { id: '4', accountNumber: '4', code: '4', name: 'DESPESAS', type: AccountType.EXPENSE, nature: AccountNature.DEBIT, parentId: null, level: 1, isAnalytical: false },
  { id: '41', accountNumber: '40', code: '4.1', name: 'Despesas Fixas', type: AccountType.EXPENSE, nature: AccountNature.DEBIT, parentId: '4', level: 2, isAnalytical: false },
  { id: '411', accountNumber: '400', code: '4.1.01', name: 'Moradia', type: AccountType.EXPENSE, nature: AccountNature.DEBIT, parentId: '41', level: 3, isAnalytical: true },
  { id: '412', accountNumber: '401', code: '4.1.02', name: 'Alimentação', type: AccountType.EXPENSE, nature: AccountNature.DEBIT, parentId: '41', level: 3, isAnalytical: true },
  
  // 5. PATRIMÔNIO LÍQUIDO (Necessário para ARE)
  { id: '5', accountNumber: '5', code: '5', name: 'PATRIMÔNIO LÍQUIDO', type: AccountType.EQUITY, nature: AccountNature.CREDIT, parentId: null, level: 1, isAnalytical: false },
  { id: '51', accountNumber: '50', code: '5.1', name: 'Resultados Acumulados', type: AccountType.EQUITY, nature: AccountNature.CREDIT, parentId: '5', level: 2, isAnalytical: false },
  { id: '511', accountNumber: '500', code: '5.1.01', name: 'Superávit/Déficit do Período', type: AccountType.EQUITY, nature: AccountNature.CREDIT, parentId: '51', level: 3, isAnalytical: true },
];

export class AccountingDatabase extends Dexie {
  accounts!: Table<Account, string>;
  transactions!: Table<Transaction, string>;
  costCenters!: Table<CostCenter, string>;
  standardEntries!: Table<StandardEntry, string>;
  budgets!: Table<Budget, string>;

  constructor() {
    super('ContabilPessoalProDB');
    
    // Version 6: Added accountNumber with unique index
    (this as any).version(6).stores({
      accounts: 'id, &code, &accountNumber, parentId', 
      transactions: 'id, date, debitAccountId, creditAccountId, costCenterId, batchId',
      costCenters: 'id, &code',
      standardEntries: 'id',
      budgets: 'id, [accountId+month+year]'
    });

    (this as any).on('populate', () => {
      this.accounts.bulkAdd(INITIAL_ACCOUNTS);
    });
  }
}

export const db = new AccountingDatabase();