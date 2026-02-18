import React, { useState, useEffect } from 'react';
import { useAccounting } from '../context/AccountingContext';
import { useToast } from '../context/ToastContext';
import { AccountType } from '../types';
import { formatCurrency } from '../utils';
import { ChevronsRight, ArrowRight } from 'lucide-react';

// --- Sub-component for Input Cell ---
interface BudgetInputCellProps {
  initialValue: number;
  onSave: (val: string) => void;
  onReplicate: (val: string) => void;
  isLast: boolean;
}

const BudgetInputCell: React.FC<BudgetInputCellProps> = ({ initialValue, onSave, onReplicate, isLast }) => {
  const [value, setValue] = useState(initialValue?.toString() || '');

  // Update local state when db/context updates (e.g. after a replication triggers a change here)
  useEffect(() => {
    setValue(initialValue ? initialValue.toString() : '');
  }, [initialValue]);

  const handleBlur = () => {
    onSave(value);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      (e.target as HTMLInputElement).blur();
    }
  };

  return (
    <div className="relative group flex items-center h-full">
      <input 
        type="number"
        className="w-full text-right bg-transparent outline-none focus:bg-blue-50 dark:focus:bg-blue-900/20 rounded px-1 py-1 pr-7 transition-colors text-xs font-mono"
        placeholder="0.00"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
      />
      {!isLast && (
        <button 
          className="absolute right-0 top-1/2 -translate-y-1/2 p-1 text-slate-300 hover:text-app-blue opacity-0 group-hover:opacity-100 transition-opacity z-10"
          title="Replicar este valor para os meses seguintes"
          onClick={() => onReplicate(value)}
          tabIndex={-1} // Skip tab to avoid interrupting flow
        >
          <ChevronsRight size={14} />
        </button>
      )}
    </div>
  );
};

export const Budgeting: React.FC = () => {
  const { accounts, budgets, setBudget, transactions } = useAccounting();
  const toast = useToast();
  const [year, setYear] = useState(new Date().getFullYear());
  const [viewType, setViewType] = useState<'input' | 'report'>('report');

  // Filter both Expense and Revenue accounts that are analytical
  const budgetAccounts = accounts.filter(a => 
      (a.type === AccountType.EXPENSE || a.type === AccountType.REVENUE) && 
      a.isAnalytical
  );

  const months = Array.from({ length: 12 }, (_, i) => i);

  const getBudgetValue = (accId: string, m: number) => {
    return budgets.find(b => b.accountId === accId && b.month === m && b.year === year)?.amount || 0;
  };

  const getRealizedValue = (accId: string, m: number) => {
    const startDate = new Date(year, m, 1).toISOString();
    const lastDay = new Date(year, m + 1, 0).getDate();
    const startStr = `${year}-${(m + 1).toString().padStart(2, '0')}-01`;
    const endStr = `${year}-${(m + 1).toString().padStart(2, '0')}-${lastDay}`;
    
    return transactions
      .filter(t => t.date >= startStr && t.date <= endStr && (t.debitAccountId === accId || t.creditAccountId === accId))
      .reduce((sum, t) => sum + t.amount, 0);
  };

  const handleBudgetChange = async (accId: string, m: number, val: string) => {
     const num = parseFloat(val);
     // If empty string or NaN, we assume 0 or delete? For now update if valid number.
     // If user clears input, num is NaN. We might want to set to 0.
     const finalVal = isNaN(num) ? 0 : num;
     await setBudget({ accountId: accId, month: m, year: year, amount: finalVal });
  };

  const handleReplicate = async (accId: string, startMonth: number, val: string) => {
      const num = parseFloat(val);
      if (isNaN(num)) return;

      const promises = [];
      // Replicate from next month until December
      for (let i = startMonth + 1; i < 12; i++) {
          promises.push(setBudget({ accountId: accId, month: i, year: year, amount: num }));
      }
      
      if (promises.length > 0) {
        await Promise.all(promises);
        toast(`Valor replicado para ${promises.length} meses seguintes.`, 'success');
      }
  };

  return (
    <div className="space-y-4 h-full flex flex-col animate-in fade-in duration-500">
      <div className="flex flex-col md:flex-row justify-between items-center bg-white dark:bg-slate-800 p-4 rounded-lg shadow-sm border border-slate-200 dark:border-slate-700 gap-4">
        <div>
           <h2 className="text-lg font-bold text-slate-800 dark:text-white">Orçamento Matricial</h2>
           <p className="text-sm text-slate-500 dark:text-slate-400">Planejamento e controle de Receitas e Despesas.</p>
        </div>
        <div className="flex gap-4 items-center">
           <div className="flex items-center gap-2">
             <label className="text-xs font-semibold text-slate-500 uppercase">Ano Base:</label>
             <input 
               type="number" 
               value={year} 
               onChange={e => setYear(parseInt(e.target.value))}
               className="w-20 px-3 py-1.5 border border-slate-300 dark:border-slate-600 rounded text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-app-blue outline-none"
             />
           </div>
           
           <div className="flex bg-slate-100 dark:bg-slate-700 rounded p-1">
              <button 
                onClick={() => setViewType('input')}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-all ${viewType === 'input' ? 'bg-white dark:bg-slate-600 shadow text-slate-800 dark:text-white' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700'}`}
              >
                Definir Metas
              </button>
              <button 
                onClick={() => setViewType('report')}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-all ${viewType === 'report' ? 'bg-white dark:bg-slate-600 shadow text-slate-800 dark:text-white' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700'}`}
              >
                Relatório (Orçado x Real)
              </button>
           </div>
        </div>
      </div>

      <div className="flex-1 overflow-auto custom-scrollbar bg-white dark:bg-slate-800 rounded-lg shadow-sm border border-slate-200 dark:border-slate-700">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="sticky top-0 bg-white dark:bg-slate-800 z-10 shadow-sm ring-1 ring-black ring-opacity-5">
            <tr>
              <th className="p-3 border-b border-r border-slate-200 dark:border-slate-700 min-w-[200px] font-bold text-slate-600 dark:text-slate-300 uppercase">Conta</th>
              {months.map(m => (
                <th key={m} className="p-3 border-b border-slate-200 dark:border-slate-700 text-center min-w-[100px] font-semibold text-slate-600 dark:text-slate-400">
                  {new Date(2022, m, 1).toLocaleDateString('pt-BR', { month: 'short' }).toUpperCase()}
                </th>
              ))}
              <th className="p-3 border-b border-slate-200 dark:border-slate-700 text-center min-w-[100px] bg-slate-50 dark:bg-slate-700 font-bold text-slate-700 dark:text-slate-200">TOTAL</th>
            </tr>
          </thead>
          <tbody>
            {budgetAccounts.map(acc => {
              let rowTotal = 0;
              const isRevenue = acc.type === AccountType.REVENUE;
              return (
                <tr key={acc.id} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 group/row">
                  <td className="p-2 border-r border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-300">
                     <span className={`inline-block w-2 h-2 rounded-full mr-2 ${isRevenue ? 'bg-green-400' : 'bg-red-400'}`}></span>
                    {acc.code} - {acc.name}
                  </td>
                  {months.map(m => {
                    const budget = getBudgetValue(acc.id, m);
                    const real = getRealizedValue(acc.id, m);
                    rowTotal += viewType === 'input' ? budget : real;
                    
                    if (viewType === 'input') {
                      return (
                        <td key={m} className="p-0 border-r border-slate-100 dark:border-slate-800 relative">
                          <BudgetInputCell 
                            initialValue={budget} 
                            onSave={(val) => handleBudgetChange(acc.id, m, val)}
                            onReplicate={(val) => handleReplicate(acc.id, m, val)}
                            isLast={m === 11}
                          />
                        </td>
                      );
                    } else {
                      const diff = budget - real;
                      // For Revenue: Real > Budget is Good (Green).
                      // For Expense: Real > Budget is Bad (Red).
                      const isGood = isRevenue ? (real >= budget) : (real <= budget);
                      // Avoid division by zero
                      const percent = budget !== 0 ? ((real / budget) * 100) : (real > 0 ? 100 : 0);

                      return (
                        <td key={m} className="p-2 text-right border-r border-slate-100 dark:border-slate-800">
                          <div className="flex flex-col h-full justify-center">
                            <div className="text-[10px] text-slate-400 dark:text-slate-500">M: {formatCurrency(budget)}</div>
                            <div className="font-bold text-slate-700 dark:text-slate-200">{formatCurrency(real)}</div>
                            <div className={`text-[10px] font-semibold flex justify-end gap-1 ${isGood ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                               <span>{diff > 0 ? '+' : ''}{formatCurrency(diff)}</span>
                            </div>
                          </div>
                        </td>
                      );
                    }
                  })}
                  <td className="p-2 text-right font-bold bg-slate-50 dark:bg-slate-800/50 font-mono text-slate-800 dark:text-slate-100">
                    {formatCurrency(rowTotal)}
                  </td>
                </tr>
              );
            })}
            {budgetAccounts.length === 0 && (
                <tr>
                    <td colSpan={14} className="p-8 text-center text-slate-400">
                        Nenhuma conta analítica de Receita ou Despesa encontrada. Cadastre contas no Plano de Contas primeiro.
                    </td>
                </tr>
            )}
          </tbody>
        </table>
      </div>
      
      {viewType === 'input' && (
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 bg-blue-50 dark:bg-blue-900/20 p-2 rounded border border-blue-100 dark:border-blue-800">
              <ChevronsRight size={14} className="text-app-blue"/>
              <span>Dica: Passe o mouse sobre o campo de valor e clique no ícone de setas para replicar o valor para os meses seguintes.</span>
          </div>
      )}
    </div>
  );
};