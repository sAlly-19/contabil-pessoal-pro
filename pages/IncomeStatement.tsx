import React, { useState, useMemo } from 'react';
import { useAccounting } from '../context/AccountingContext';
import { Account, AccountType } from '../types';
import { sortAccounts, formatCurrency } from '../utils';
import { Calendar, TrendingUp, TrendingDown, DollarSign, Filter, Printer } from 'lucide-react';

export const IncomeStatement: React.FC = () => {
  const { accounts, transactions } = useAccounting();
  const [month, setMonth] = useState(new Date().getMonth());
  const [year, setYear] = useState(new Date().getFullYear());

  const months = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];

  const reportData = useMemo(() => {
    const startDate = new Date(year, month, 1);
    const endDate = new Date(year, month + 1, 0);
    const startStr = startDate.toISOString().split('T')[0];
    const endStr = endDate.toISOString().split('T')[0];

    // Filter only Revenue and Expense accounts
    const resultAccounts = accounts.filter(
      a => a.type === AccountType.REVENUE || a.type === AccountType.EXPENSE
    );

    // Helper to get transaction sum for an account (and its children)
    const getPeriodBalance = (acc: Account) => {
        // Recursive ID gathering
        const getChildIds = (parentId: string): string[] => {
            const children = accounts.filter(a => a.parentId === parentId);
            let ids: string[] = [];
            for (const child of children) {
                if (child.isAnalytical) ids.push(child.id);
                else ids = [...ids, ...getChildIds(child.id)];
            }
            return ids;
        };

        const targetIds = acc.isAnalytical ? [acc.id] : getChildIds(acc.id);

        let debit = 0;
        let credit = 0;

        transactions.forEach(t => {
            if (t.date >= startStr && t.date <= endStr) {
                if (targetIds.includes(t.debitAccountId)) debit += t.amount;
                if (targetIds.includes(t.creditAccountId)) credit += t.amount;
            }
        });

        // For Revenue (Credit nature): Credit - Debit
        // For Expense (Debit nature): Debit - Credit
        if (acc.type === AccountType.REVENUE) return credit - debit;
        return debit - credit;
    };

    // Calculate balances
    const rows = resultAccounts.map(acc => ({
        ...acc,
        balance: getPeriodBalance(acc)
    }));

    // Filter out accounts with zero balance to clean up report (optional, can be toggleable)
    // For now, we keep synthetic groups if they have children with balance, 
    // or analyticals if they have balance. 
    // Simple approach: show all sorted, visually dim zeros.
    
    // Calculate Totals for Vertical Analysis
    // Total Revenue is usually the root group of Revenues
    const totalRevenueAccount = rows.find(r => r.type === AccountType.REVENUE && r.level === 1);
    const totalRevenueValue = totalRevenueAccount ? totalRevenueAccount.balance : 
                              rows.filter(r => r.type === AccountType.REVENUE && r.level === 1).reduce((s, c) => s + c.balance, 0);

    // Add % column
    const processedRows = rows.map(r => ({
        ...r,
        percentage: totalRevenueValue > 0 ? (r.balance / totalRevenueValue) * 100 : 0
    }));

    return {
        rows: sortAccounts(processedRows),
        totalRevenue: totalRevenueValue,
        totalExpense: rows.filter(r => r.type === AccountType.EXPENSE && r.level === 1).reduce((s, c) => s + c.balance, 0)
    };
  }, [accounts, transactions, month, year]);

  const netResult = reportData.totalRevenue - reportData.totalExpense;

  return (
    <div className="flex flex-col h-full bg-white dark:bg-slate-800 shadow-sm border border-slate-200 dark:border-slate-700 rounded-lg transition-colors animate-in fade-in duration-500">
      
      {/* Header / Filters */}
      <div className="p-6 border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 rounded-t-lg flex flex-col md:flex-row justify-between items-center gap-4">
         <div className="flex items-center gap-3">
            <div className="p-3 bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 rounded-lg">
                <Calendar size={24} />
            </div>
            <div>
                <h2 className="text-lg font-bold text-slate-800 dark:text-white">Demonstrativo de Resultado</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">Análise econômica de receitas e despesas</p>
            </div>
         </div>

         <div className="flex gap-3 items-center bg-white dark:bg-slate-900 p-2 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm">
            <select 
                value={month} 
                onChange={e => setMonth(parseInt(e.target.value))}
                className="bg-transparent text-sm font-medium text-slate-700 dark:text-slate-200 outline-none cursor-pointer"
            >
                {months.map((m, i) => <option key={i} value={i}>{m}</option>)}
            </select>
            <span className="text-slate-300 dark:text-slate-600">|</span>
            <input 
                type="number" 
                value={year}
                onChange={e => setYear(parseInt(e.target.value))}
                className="w-16 bg-transparent text-sm font-medium text-slate-700 dark:text-slate-200 outline-none text-center"
            />
         </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-0 border-b border-slate-200 dark:border-slate-700">
          <div className="p-6 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-700 flex flex-col items-center justify-center bg-green-50/30 dark:bg-green-900/10">
              <span className="text-xs font-bold uppercase text-green-600 dark:text-green-400 mb-1 flex items-center gap-1">
                  <TrendingUp size={14}/> Receita Total
              </span>
              <span className="text-2xl font-mono font-bold text-slate-800 dark:text-slate-100">{formatCurrency(reportData.totalRevenue)}</span>
          </div>
          <div className="p-6 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-700 flex flex-col items-center justify-center bg-red-50/30 dark:bg-red-900/10">
              <span className="text-xs font-bold uppercase text-red-600 dark:text-red-400 mb-1 flex items-center gap-1">
                  <TrendingDown size={14}/> Despesa Total
              </span>
              <span className="text-2xl font-mono font-bold text-slate-800 dark:text-slate-100">{formatCurrency(reportData.totalExpense)}</span>
          </div>
          <div className={`p-6 flex flex-col items-center justify-center ${netResult >= 0 ? 'bg-indigo-50/30 dark:bg-indigo-900/10' : 'bg-orange-50/30 dark:bg-orange-900/10'}`}>
              <span className={`text-xs font-bold uppercase mb-1 flex items-center gap-1 ${netResult >= 0 ? 'text-indigo-600 dark:text-indigo-400' : 'text-orange-600 dark:text-orange-400'}`}>
                  <DollarSign size={14}/> Resultado Líquido
              </span>
              <span className="text-2xl font-mono font-bold text-slate-800 dark:text-slate-100">{formatCurrency(netResult)}</span>
          </div>
      </div>

      {/* Report Table */}
      <div className="flex-1 overflow-auto custom-scrollbar p-6">
        <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-white dark:bg-slate-800 z-10">
                <tr>
                    <th className="py-2 px-4 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase border-b-2 border-slate-100 dark:border-slate-700 w-full">Conta</th>
                    <th className="py-2 px-4 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase border-b-2 border-slate-100 dark:border-slate-700 text-right whitespace-nowrap">Saldo (R$)</th>
                    <th className="py-2 px-4 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase border-b-2 border-slate-100 dark:border-slate-700 text-right whitespace-nowrap">Análise Vert. (%)</th>
                </tr>
            </thead>
            <tbody>
                {reportData.rows.map(row => {
                    // Skip rows with 0 balance if they are analytical, to keep report clean
                    // But show Synthetic rows to maintain structure, unless they are 0 too
                    if (Math.abs(row.balance) < 0.01 && row.isAnalytical) return null;

                    const isSynthetic = !row.isAnalytical;
                    const isRevenue = row.type === AccountType.REVENUE;
                    
                    // Styling logic
                    const paddingLeft = (row.level - 1) * 24;
                    const fontSize = row.level === 1 ? 'text-base' : 'text-sm';
                    const fontWeight = isSynthetic ? 'font-bold' : 'font-normal';
                    const textColor = isSynthetic ? 'text-slate-800 dark:text-white' : 'text-slate-600 dark:text-slate-300';
                    const bgColor = isSynthetic && row.level === 1 ? 'bg-slate-50 dark:bg-slate-700/30' : '';
                    const border = isSynthetic ? 'border-b border-slate-100 dark:border-slate-700' : 'border-b border-slate-50 dark:border-slate-800';

                    // Color for values
                    let valueColor = 'text-slate-700 dark:text-slate-300';
                    if (row.isAnalytical || row.level === 1) {
                         valueColor = isRevenue ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400';
                    }

                    return (
                        <tr key={row.id} className={`${bgColor} ${border} hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors`}>
                            <td className="py-2 px-4" style={{ paddingLeft: `${paddingLeft}px` }}>
                                <div className={`flex items-center ${textColor} ${fontSize} ${fontWeight}`}>
                                    <span className="font-mono text-xs opacity-50 mr-3 w-16">{row.code}</span>
                                    {row.name}
                                </div>
                            </td>
                            <td className={`py-2 px-4 text-right font-mono ${valueColor} ${fontWeight} ${fontSize}`}>
                                {formatCurrency(row.balance)}
                            </td>
                            <td className="py-2 px-4 text-right">
                                <div className="flex items-center justify-end gap-2">
                                    <span className="text-xs text-slate-500 font-mono">{row.percentage.toFixed(1)}%</span>
                                    <div className="w-16 h-1.5 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                                        <div 
                                            className={`h-full rounded-full ${isRevenue ? 'bg-green-500' : 'bg-red-500'}`} 
                                            style={{ width: `${Math.min(row.percentage, 100)}%` }}
                                        />
                                    </div>
                                </div>
                            </td>
                        </tr>
                    );
                })}
            </tbody>
        </table>
      </div>
    </div>
  );
};