import React, { createContext, useContext, ReactNode, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Account, Transaction, AccountNature, AccountType, CostCenter, StandardEntry, Budget } from '../types';
import { getAccountNature, calculateLevel, generateId, escapeCSV, parseCSVLine, parseLocaleNumber } from '../utils';
import { db, INITIAL_ACCOUNTS } from '../db';

interface AccountingContextProps {
  accounts: Account[];
  transactions: Transaction[];
  costCenters: CostCenter[];
  standardEntries: StandardEntry[];
  budgets: Budget[];
  
  // Account CRUD
  addAccount: (account: Omit<Account, 'id' | 'level' | 'nature'>) => Promise<void>;
  updateAccount: (id: string, account: Partial<Account>) => Promise<void>;
  deleteAccount: (id: string) => Promise<void>;
  bulkAddAccounts: (accounts: Omit<Account, 'id' | 'level' | 'nature'>[]) => Promise<void>;
  
  // Transaction CRUD
  addTransaction: (transaction: Omit<Transaction, 'id' | 'createdAt'>) => Promise<string>; // Returns ID
  updateTransaction: (id: string, transaction: Partial<Transaction>) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  bulkAddTransactions: (transactions: Omit<Transaction, 'id' | 'createdAt'>[]) => Promise<string[]>; // Returns IDs
  
  // Cost Center CRUD
  addCostCenter: (cc: Omit<CostCenter, 'id'>) => Promise<void>;
  deleteCostCenter: (id: string) => Promise<void>;

  // Standard Entry CRUD
  addStandardEntry: (entry: Omit<StandardEntry, 'id'>) => Promise<void>;
  deleteStandardEntry: (id: string) => Promise<void>;

  // Budget CRUD
  setBudget: (budget: Omit<Budget, 'id'>) => Promise<void>;

  // Tools
  getAccountById: (id: string) => Account | undefined;
  exportBackup: () => Promise<string>;
  restoreBackup: (jsonData: string) => Promise<void>;
  exportBackupCSV: () => Promise<string>;
  restoreBackupCSV: (csvData: string) => Promise<void>;
}

const AccountingContext = createContext<AccountingContextProps | undefined>(undefined);

const arrayToCSV = (data: any[]): string => {
  if (data.length === 0) return '';
  const headers = Object.keys(data[0]);
  const headerRow = headers.join(',');
  const rows = data.map(row => {
    return headers.map(fieldName => escapeCSV(row[fieldName])).join(',');
  });
  return [headerRow, ...rows].join('\n');
};

const csvToArray = (csvText: string): any[] => {
  const lines = csvText.trim().split('\n');
  if (lines.length < 2) return [];
  const headers = parseCSVLine(lines[0].trim());
  
  return lines.slice(1).map(line => {
    const values = parseCSVLine(line.trim());
    const obj: any = {};
    headers.forEach((header, index) => {
      let val = values[index];
      // Basic type restoration attempts will be done in restoreBackupCSV
      // Here we just map raw strings
      obj[header] = val;
    });
    return obj;
  });
};

export const AccountingProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const accounts = useLiveQuery(() => db.accounts.orderBy('code').toArray(), []) ?? [];
  const transactions = useLiveQuery(() => db.transactions.orderBy('date').reverse().toArray(), []) ?? [];
  const costCenters = useLiveQuery(() => db.costCenters.orderBy('code').toArray(), []) ?? [];
  const standardEntries = useLiveQuery(() => db.standardEntries.toArray(), []) ?? [];
  const budgets = useLiveQuery(() => db.budgets.toArray(), []) ?? [];

  useEffect(() => {
    const seedIfEmpty = async () => {
      try {
        const count = await db.accounts.count();
        if (count === 0) {
          console.log("Seeding database via Context...");
          await db.accounts.bulkAdd(INITIAL_ACCOUNTS);
        }
      } catch (err) {
        console.error("Seeding failed", err);
      }
    };
    seedIfEmpty();
  }, []);

  // --- Accounts ---
  const addAccount = async (newAccountData: Omit<Account, 'id' | 'level' | 'nature'>) => {
    await (db as any).transaction('rw', db.accounts, async () => {
      const nature = getAccountNature(newAccountData.type);
      const level = calculateLevel(newAccountData.code);
      const existing = await db.accounts.where('code').equals(newAccountData.code).first();
      if (existing) throw new Error(`O código da conta '${newAccountData.code}' já existe.`);
      await db.accounts.add({ ...newAccountData, id: generateId(), nature, level });
    });
  };

  const updateAccount = async (id: string, updates: Partial<Account>) => {
    await (db as any).transaction('rw', db.accounts, async () => {
      const original = await db.accounts.get(id);
      if (!original) throw new Error("Conta não encontrada.");

      // CASCADING UPDATE LOGIC
      // If code changes, we must update all children codes to maintain hierarchy
      if (updates.code && updates.code !== original.code) {
         const oldCode = original.code;
         const newCode = updates.code;

         // 1. Check uniqueness for the account being edited
         const conflict = await db.accounts.where('code').equals(newCode).first();
         if (conflict && conflict.id !== id) {
             throw new Error(`O código '${newCode}' já está em uso.`);
         }

         // 2. Find all descendants (e.g. '1.1.' matches '1.1.01')
         // We filter by startsWith using string comparison logic
         const descendants = await db.accounts
             .filter(a => a.code.startsWith(oldCode + '.'))
             .toArray();

         // 3. Update descendants
         for (const child of descendants) {
             // Calculate new code: replace the prefix
             // Ex: Old '1.1', New '1.5', Child '1.1.05' -> suffix '.05' -> New Child '1.5.05'
             const suffix = child.code.substring(oldCode.length);
             const newChildCode = newCode + suffix;

             // Check collision (rare, but good to be safe)
             const childConflict = await db.accounts.where('code').equals(newChildCode).first();
             if (childConflict && childConflict.id !== child.id) {
                 throw new Error(`Não foi possível atualizar a hierarquia: O código derivado '${newChildCode}' já existe.`);
             }

             await db.accounts.update(child.id, {
                 code: newChildCode,
                 level: calculateLevel(newChildCode)
                 // parentId remains the same as IDs do not change
             });
         }
      }

      // Apply updates to the target account
      let finalUpdates = { ...updates };
      if (updates.code) {
        finalUpdates.level = calculateLevel(updates.code);
      }
      if (updates.type) finalUpdates.nature = getAccountNature(updates.type);
      
      await db.accounts.update(id, finalUpdates);
    });
  };

  const deleteAccount = async (id: string) => {
    await (db as any).transaction('rw', db.accounts, db.transactions, async () => {
      const hasTransactions = await db.transactions.where('debitAccountId').equals(id).or('creditAccountId').equals(id).count();
      if (hasTransactions > 0) throw new Error("Não é possível excluir conta com lançamentos vinculados.");
      const hasChildren = await db.accounts.where('parentId').equals(id).count();
      if (hasChildren > 0) throw new Error("Não é possível excluir conta sintética que possui contas filhas.");
      await db.accounts.delete(id);
    });
  };

  const bulkAddAccounts = async (accs: Omit<Account, 'id' | 'level' | 'nature'>[]) => {
     await (db as any).transaction('rw', db.accounts, async () => {
        for (const accData of accs) {
            const nature = getAccountNature(accData.type);
            const level = calculateLevel(accData.code);
            const existing = await db.accounts.where('code').equals(accData.code).first();
            if (!existing) {
                await db.accounts.add({ ...accData, id: generateId(), nature, level });
            }
        }
     });
  };

  // --- Transactions ---
  const addTransaction = async (transactionData: Omit<Transaction, 'id' | 'createdAt'>): Promise<string> => {
    const id = generateId();
    await (db as any).transaction('rw', db.transactions, async () => {
      await db.transactions.add({ ...transactionData, id, createdAt: new Date().toISOString() });
    });
    return id;
  };

  const updateTransaction = async (id: string, updates: Partial<Transaction>) => {
    await (db as any).transaction('rw', db.transactions, async () => {
      await db.transactions.update(id, updates);
    });
  };

  const deleteTransaction = async (id: string) => {
    try {
      await (db as any).transaction('rw', db.transactions, async () => {
        const tx = await db.transactions.get(id);
        if (!tx) return; // Not found, maybe already deleted

        if (tx.batchId) {
          // It's a split transaction part. Delete all parts to maintain balance.
          const batchItems = await db.transactions.where('batchId').equals(tx.batchId).toArray();
          const idsToDelete = batchItems.map(t => t.id);
          await db.transactions.bulkDelete(idsToDelete);
        } else {
          // Single transaction
          await db.transactions.delete(id);
        }
      });
    } catch (e) {
      console.error("Delete failed", e);
      throw new Error("Erro ao excluir. Tente novamente.");
    }
  };

  const bulkAddTransactions = async (txs: Omit<Transaction, 'id' | 'createdAt'>[]): Promise<string[]> => {
    const ids: string[] = [];
    await (db as any).transaction('rw', db.transactions, async () => {
      const preparedTxs = txs.map(t => {
        const id = t.batchId ? generateId() : (t as any).id || generateId();
        ids.push(id);
        return { 
          ...t, 
          id,
          createdAt: new Date().toISOString() 
        };
      });
      await db.transactions.bulkAdd(preparedTxs);
    });
    return ids;
  };

  // --- Cost Centers ---
  const addCostCenter = async (cc: Omit<CostCenter, 'id'>) => {
    await db.costCenters.add({ ...cc, id: generateId() });
  };

  const deleteCostCenter = async (id: string) => {
    await db.costCenters.delete(id);
  };

  // --- Standard Entries ---
  const addStandardEntry = async (entry: Omit<StandardEntry, 'id'>) => {
    await db.standardEntries.add({ ...entry, id: generateId() });
  };

  const deleteStandardEntry = async (id: string) => {
    await db.standardEntries.delete(id);
  };

  // --- Budgets ---
  const setBudget = async (budget: Omit<Budget, 'id'>) => {
    await (db as any).transaction('rw', db.budgets, async () => {
      // Check if exists
      const existing = await db.budgets
        .where('[accountId+month+year]')
        .equals([budget.accountId, budget.month, budget.year])
        .first();
      
      if (existing) {
        await db.budgets.update(existing.id, { amount: budget.amount });
      } else {
        await db.budgets.add({ ...budget, id: generateId() });
      }
    });
  };

  // --- Tools ---
  const getAccountById = (id: string) => accounts.find(a => a.id === id);

  const exportBackup = async () => {
    const backup = {
      accounts: await db.accounts.toArray(),
      transactions: await db.transactions.toArray(),
      costCenters: await db.costCenters.toArray(),
      standardEntries: await db.standardEntries.toArray(),
      budgets: await db.budgets.toArray(),
      timestamp: new Date().toISOString(),
      version: 5
    };
    return JSON.stringify(backup, null, 2);
  };

  const restoreBackup = async (jsonData: string) => {
    // This function must propagate errors to be caught by UI
    const backup = JSON.parse(jsonData);
    
    // Explicitly check for accounts array as a validity token
    if (!backup.accounts || !Array.isArray(backup.accounts)) {
        throw new Error("JSON inválido: Propriedade 'accounts' ausente ou incorreta.");
    }
    
    // Pass tables as an array to avoid argument length limit in Dexie transaction overload
    await (db as any).transaction('rw', [db.accounts, db.transactions, db.costCenters, db.standardEntries, db.budgets], async () => {
      // 1. Clear everything
      await db.accounts.clear();
      await db.transactions.clear();
      await db.costCenters.clear();
      await db.standardEntries.clear();
      await db.budgets.clear();

      // 2. Add data back. We use bulkAdd for speed.
      if (backup.accounts.length > 0) await db.accounts.bulkAdd(backup.accounts);
      if (backup.transactions.length > 0) await db.transactions.bulkAdd(backup.transactions);
      if (backup.costCenters && backup.costCenters.length > 0) await db.costCenters.bulkAdd(backup.costCenters);
      if (backup.standardEntries && backup.standardEntries.length > 0) await db.standardEntries.bulkAdd(backup.standardEntries);
      if (backup.budgets && backup.budgets.length > 0) await db.budgets.bulkAdd(backup.budgets);
    });
  };

  // --- CSV BACKUP LOGIC ---

  const exportBackupCSV = async () => {
    const _accounts = await db.accounts.toArray();
    const _transactions = await db.transactions.toArray();
    const _costCenters = await db.costCenters.toArray();
    const _standardEntries = await db.standardEntries.toArray();
    const _budgets = await db.budgets.toArray();

    let fullCSV = "";
    
    fullCSV += "### TABLE: ACCOUNTS ###\n";
    fullCSV += arrayToCSV(_accounts) + "\n\n";

    fullCSV += "### TABLE: TRANSACTIONS ###\n";
    fullCSV += arrayToCSV(_transactions) + "\n\n";

    fullCSV += "### TABLE: COSTCENTERS ###\n";
    fullCSV += arrayToCSV(_costCenters) + "\n\n";

    fullCSV += "### TABLE: STANDARDENTRIES ###\n";
    fullCSV += arrayToCSV(_standardEntries) + "\n\n";

    fullCSV += "### TABLE: BUDGETS ###\n";
    fullCSV += arrayToCSV(_budgets) + "\n";

    return fullCSV;
  };

  const restoreBackupCSV = async (csvData: string) => {
    const sections = csvData.split('### TABLE: ');
    
    let parsedAccounts: any[] = [];
    let parsedTransactions: any[] = [];
    let parsedCostCenters: any[] = [];
    let parsedStandardEntries: any[] = [];
    let parsedBudgets: any[] = [];

    sections.forEach(section => {
      if (!section.trim()) return;
      
      const firstLineEnd = section.indexOf('###');
      if (firstLineEnd === -1) return; // Should allow '###\n'
      
      const tableName = section.substring(0, firstLineEnd).trim();
      const csvContent = section.substring(firstLineEnd + 3).trim();

      if (!csvContent) return;

      const rawData = csvToArray(csvContent);

      switch(tableName) {
        case 'ACCOUNTS':
          parsedAccounts = rawData.map(r => ({
             ...r,
             level: parseInt(r.level),
             isAnalytical: r.isAnalytical === 'true' || r.isAnalytical === '1',
             parentId: r.parentId === '' ? null : r.parentId
          }));
          break;
        case 'TRANSACTIONS':
          parsedTransactions = rawData.map(r => ({
             ...r,
             amount: parseLocaleNumber(r.amount),
             isRecurring: r.isRecurring === 'true' || r.isRecurring === '1',
             batchId: r.batchId === '' ? undefined : r.batchId,
             costCenterId: r.costCenterId === '' ? undefined : r.costCenterId
          }));
          break;
        case 'COSTCENTERS':
          parsedCostCenters = rawData;
          break;
        case 'STANDARDENTRIES':
          parsedStandardEntries = rawData.map(r => ({
             ...r,
             defaultAmount: r.defaultAmount ? parseLocaleNumber(r.defaultAmount) : undefined
          }));
          break;
        case 'BUDGETS':
          parsedBudgets = rawData.map(r => ({
             ...r,
             month: parseInt(r.month),
             year: parseInt(r.year),
             amount: parseLocaleNumber(r.amount)
          }));
          break;
      }
    });

    if (parsedAccounts.length === 0) throw new Error("CSV Inválido ou sem Contas.");

    await (db as any).transaction('rw', [db.accounts, db.transactions, db.costCenters, db.standardEntries, db.budgets], async () => {
      await db.accounts.clear();
      await db.transactions.clear();
      await db.costCenters.clear();
      await db.standardEntries.clear();
      await db.budgets.clear();

      await db.accounts.bulkAdd(parsedAccounts);
      if (parsedTransactions.length) await db.transactions.bulkAdd(parsedTransactions);
      if (parsedCostCenters.length) await db.costCenters.bulkAdd(parsedCostCenters);
      if (parsedStandardEntries.length) await db.standardEntries.bulkAdd(parsedStandardEntries);
      if (parsedBudgets.length) await db.budgets.bulkAdd(parsedBudgets);
    });
  };

  return (
    <AccountingContext.Provider value={{ 
      accounts, transactions, costCenters, standardEntries, budgets,
      addAccount, updateAccount, deleteAccount, bulkAddAccounts,
      addTransaction, updateTransaction, deleteTransaction, bulkAddTransactions,
      addCostCenter, deleteCostCenter,
      addStandardEntry, deleteStandardEntry,
      setBudget,
      getAccountById, 
      exportBackup, restoreBackup,
      exportBackupCSV, restoreBackupCSV
    }}>
      {children}
    </AccountingContext.Provider>
  );
};

export const useAccounting = () => {
  const context = useContext(AccountingContext);
  if (!context) throw new Error('useAccounting must be used within an AccountingProvider');
  return context;
};