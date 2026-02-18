import React, { useState, useMemo, useEffect } from 'react';
import { useAccounting } from '../context/AccountingContext';
import { sortAccounts, formatCurrency } from '../utils';
import { AccountNature } from '../types';
import { Printer, Download, Filter } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';

export const TrialBalance: React.FC = () => {
  const { accounts, transactions } = useAccounting();
  const [month, setMonth] = useState(new Date().getMonth());
  const [year, setYear] = useState(new Date().getFullYear());
  const [filterText, setFilterText] = useState('');
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  // Load filter from URL if present
  useEffect(() => {
    const filterParam = searchParams.get('filter');
    if (filterParam) setFilterText(filterParam);
  }, [searchParams]);

  const reportData = useMemo(() => {
    // Determine start and end date of the period
    const startDate = new Date(year, month, 1);
    const endDate = new Date(year, month + 1, 0); // Last day of month

    const startStr = startDate.toISOString().split('T')[0];
    const endStr = endDate.toISOString().split('T')[0];

    // O(N) Optimization: Pre-calculate balances for analytical accounts
    const analyticalBalances = new Map<string, { initial: number, debit: number, credit: number }>();

    // Initialize Map with 0 for all analytical accounts
    accounts.filter(a => a.isAnalytical).forEach(a => {
        analyticalBalances.set(a.id, { initial: 0, debit: 0, credit: 0 });
    });

    // Single pass through transactions
    for (const t of transactions) {
        // Initial Balance (Before period)
        if (t.date < startStr) {
            const db = analyticalBalances.get(t.debitAccountId);
            if (db) db.initial += t.amount;
            
            const cr = analyticalBalances.get(t.creditAccountId);
            if (cr) cr.initial -= t.amount;
        } 
        // Period Movement
        else if (t.date >= startStr && t.date <= endStr) {
            const db = analyticalBalances.get(t.debitAccountId);
            if (db) db.debit += t.amount;
            
            const cr = analyticalBalances.get(t.creditAccountId);
            if (cr) cr.credit += t.amount;
        }
    }

    // Function to aggregate data for synthetic accounts (sum of children)
    // Memoized child lookup to avoid repeated filtering
    const childMap = new Map<string, string[]>();
    accounts.forEach(a => {
        if (a.parentId) {
            const children = childMap.get(a.parentId) || [];
            children.push(a.id);
            childMap.set(a.parentId, children);
        }
    });

    // Helper to compute values recursively
    // We use a cache to prevent re-calculating the same node multiple times in the recursion stack
    const calcCache = new Map<string, { initial: number, debit: number, credit: number }>();

    const getAggregatedValues = (accId: string): { initial: number, debit: number, credit: number } => {
        if (calcCache.has(accId)) return calcCache.get(accId)!;

        const acc = accounts.find(a => a.id === accId);
        if (!acc) return { initial: 0, debit: 0, credit: 0 };

        if (acc.isAnalytical) {
            return analyticalBalances.get(accId) || { initial: 0, debit: 0, credit: 0 };
        }

        // It is synthetic, sum children
        const childrenIds = childMap.get(accId) || [];
        let total = { initial: 0, debit: 0, credit: 0 };

        for (const childId of childrenIds) {
            const childValues = getAggregatedValues(childId);
            total.initial += childValues.initial;
            total.debit += childValues.debit;
            total.credit += childValues.credit;
        }

        calcCache.set(accId, total);
        return total;
    };

    const rows = accounts.map(account => {
      const { initial, debit, credit } = getAggregatedValues(account.id);
      
      // Calculate final balance based on initial + movement
      // This is generic math. The visual representation (D/C) is handled in formatBalance.
      let finalCalc = initial + debit - credit;

      return {
        ...account,
        initial,
        debit,
        credit,
        final: finalCalc
      };
    });

    const sorted = sortAccounts(rows);
    
    // Filtering logic
    if (!filterText) return sorted;

    const lowerFilter = filterText.toLowerCase();
    
    return sorted.filter(row => 
       row.code.includes(lowerFilter) || 
       row.accountNumber.includes(lowerFilter) ||
       row.name.toLowerCase().includes(lowerFilter)
    );

  }, [accounts, transactions, month, year, filterText]);

  // Totals for the footer
  const totalDebit = reportData.filter(a => a.level === 1).reduce((acc, curr) => acc + curr.debit, 0);
  const totalCredit = reportData.filter(a => a.level === 1).reduce((acc, curr) => acc + curr.credit, 0);

  const months = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];

  const BalanceBadge: React.FC<{ value: number }> = ({ value }) => {
     if (value === 0) return <span className="text-slate-300 dark:text-slate-600">-</span>;
     
     const absVal = Math.abs(value);
     const isDebit = value > 0; // In our logic, + is Debit
     
     return (
         <div className="flex items-center justify-end gap-2">
             <span>{formatCurrency(absVal)}</span>
             <span className={`
                 text-[9px] font-bold px-1.5 py-0.5 rounded border
                 ${isDebit 
                    ? 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-300 dark:border-blue-800' 
                    : 'bg-red-50 text-red-700 border-red-200 dark:bg-red-900/30 dark:text-red-300 dark:border-red-800'
                 }
             `}>
                 {isDebit ? 'D' : 'C'}
             </span>
         </div>
     );
  };

  const handleRowClick = (accountId: string, isAnalytical: boolean) => {
    if (isAnalytical) {
        // Drill-down to General Ledger with date context
        navigate(`/razao?accountId=${accountId}&month=${month}&year=${year}`);
    } else {
        // Maybe expand/collapse in future, for now filter balance
        setFilterText(accounts.find(a => a.id === accountId)?.code || '');
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="flex flex-col h-full bg-white dark:bg-slate-800 shadow-sm border border-slate-200 dark:border-slate-700 rounded-lg transition-colors print-area">
      
      {/* Hidden Print Header */}
      <div className="hidden print-header p-4">
        <h1 className="text-2xl font-bold text-black uppercase">Balancete de Verificação</h1>
        <p className="text-sm text-gray-600">
           Período: {months[month]} de {year}
        </p>
        <p className="text-xs text-gray-500 mt-1">Gerado em: {new Date().toLocaleString('pt-BR')}</p>
      </div>

      <div className="p-4 border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 rounded-t-lg flex flex-col md:flex-row justify-between items-end gap-4">
         <div className="flex flex-wrap gap-4 items-end w-full md:w-auto">
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Mês</label>
              <select 
                value={month} 
                onChange={e => setMonth(parseInt(e.target.value))}
                className="px-3 py-1.5 border border-slate-300 dark:border-slate-600 rounded text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-1 focus:ring-app-blue outline-none"
              >
                {months.map((m, i) => <option key={i} value={i}>{m}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Ano</label>
              <input 
                type="number" 
                value={year}
                onChange={e => setYear(parseInt(e.target.value))}
                className="w-20 px-3 py-1.5 border border-slate-300 dark:border-slate-600 rounded text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-1 focus:ring-app-blue outline-none"
              />
            </div>
            <div className="flex-1 min-w-[200px]">
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Filtrar Conta ou Grupo</label>
              <div className="relative">
                <input 
                   type="text" 
                   placeholder="Ex: 101, 1.1 ou Caixa" 
                   value={filterText}
                   onChange={e => setFilterText(e.target.value)}
                   className="w-full pl-8 pr-3 py-1.5 border border-slate-300 dark:border-slate-600 rounded text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-1 focus:ring-app-blue outline-none"
                />
                <Filter size={14} className="absolute left-2.5 top-2 text-slate-400" />
              </div>
            </div>
         </div>
         
         <div className="flex space-x-2">
            <button 
              onClick={handlePrint}
              className="flex items-center px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded hover:bg-slate-50 dark:hover:bg-slate-700"
            >
              <Printer size={14} className="mr-2" /> Imprimir
            </button>
         </div>
      </div>

      <div className="flex-1 overflow-auto custom-scrollbar">
        <table className="w-full text-left border-collapse">
          <thead className="bg-white dark:bg-slate-800 sticky top-0 z-10 shadow-sm ring-1 ring-black ring-opacity-5">
            <tr>
              <th className="py-2 px-4 text-xs font-bold text-slate-700 dark:text-slate-300 uppercase border-b border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-800 w-20">Conta</th>
              <th className="py-2 px-4 text-xs font-bold text-slate-700 dark:text-slate-300 uppercase border-b border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-800 w-32">Código</th>
              <th className="py-2 px-4 text-xs font-bold text-slate-700 dark:text-slate-300 uppercase border-b border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-800">Descrição</th>
              <th className="py-2 px-4 text-xs font-bold text-slate-700 dark:text-slate-300 uppercase border-b border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-800 text-right">Saldo Anterior</th>
              <th className="py-2 px-4 text-xs font-bold text-slate-700 dark:text-slate-300 uppercase border-b border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-800 text-right">Débitos</th>
              <th className="py-2 px-4 text-xs font-bold text-slate-700 dark:text-slate-300 uppercase border-b border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-800 text-right">Créditos</th>
              <th className="py-2 px-4 text-xs font-bold text-slate-700 dark:text-slate-300 uppercase border-b border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-800 text-right">Saldo Atual</th>
            </tr>
          </thead>
          <tbody>
            {reportData.map(row => {
              const hasActivity = row.initial !== 0 || row.debit !== 0 || row.credit !== 0 || row.final !== 0;
              if (!hasActivity && row.isAnalytical && !filterText) return null;

              const isSynthetic = !row.isAnalytical;
              const rowStyle = isSynthetic 
                ? "font-semibold bg-slate-50 dark:bg-slate-800/50 text-slate-800 dark:text-slate-200" 
                : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer";
              const paddingLeft = (row.level - 1) * 16 + 16;

              return (
                <tr 
                    key={row.id} 
                    className={`border-b border-slate-100 dark:border-slate-800 text-xs ${rowStyle} transition-colors`}
                    onClick={() => handleRowClick(row.id, row.isAnalytical)}
                >
                  <td className="py-1.5 px-4 font-mono text-slate-500 dark:text-slate-500">{row.accountNumber}</td>
                  <td className="py-1.5 pr-4 font-mono" style={{ paddingLeft: `${paddingLeft}px` }}>{row.code}</td>
                  <td className="py-1.5 px-4">{row.name}</td>
                  <td className="py-1.5 px-4 text-right font-mono"><BalanceBadge value={row.initial} /></td>
                  <td className="py-1.5 px-4 text-right font-mono text-app-blue dark:text-blue-400">{row.debit > 0 ? formatCurrency(row.debit) : '-'}</td>
                  <td className="py-1.5 px-4 text-right font-mono text-app-red dark:text-red-400">{row.credit > 0 ? formatCurrency(row.credit) : '-'}</td>
                  <td className="py-1.5 px-4 text-right font-mono"><BalanceBadge value={row.final} /></td>
                </tr>
              );
            })}
          </tbody>
          {!filterText && (
            <tfoot className="bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-white font-bold text-xs sticky bottom-0 border-t-2 border-slate-300 dark:border-slate-600">
               <tr>
                  <td colSpan={3} className="py-2 px-4 text-right uppercase">Totais (Nível 1)</td>
                  <td className="py-2 px-4 text-right">-</td>
                  <td className="py-2 px-4 text-right font-mono text-app-blue dark:text-blue-400">{formatCurrency(totalDebit)}</td>
                  <td className="py-2 px-4 text-right font-mono text-app-red dark:text-red-400">{formatCurrency(totalCredit)}</td>
                  <td className="py-2 px-4 text-right">-</td>
               </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
};