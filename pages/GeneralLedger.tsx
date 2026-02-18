import React, { useState, useEffect, useMemo } from 'react';
import { useAccounting } from '../context/AccountingContext';
import { sortAccounts, formatCurrency } from '../utils';
import { Search, ArrowRight, Wallet, Layers, Printer, ChevronLeft, ChevronRight } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { db } from '../db'; // Direct DB access for optimization

export const GeneralLedger: React.FC = () => {
  const { accounts, transactions, costCenters } = useAccounting();
  const [searchParams] = useSearchParams();
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [startDate, setStartDate] = useState(new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).toISOString().split('T')[0]);
  
  // Optimization: Async state for start balance
  const [startBalance, setStartBalance] = useState(0);
  const [isLoadingBalance, setIsLoadingBalance] = useState(false);

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 50;

  const analyticalAccounts = sortAccounts(accounts.filter(a => a.isAnalytical));

  // Initialize from URL param
  useEffect(() => {
    const accId = searchParams.get('accountId');
    const pMonth = searchParams.get('month');
    const pYear = searchParams.get('year');

    if (accId) {
        setSelectedAccountId(accId);
    }

    if (pMonth && pYear) {
        const m = parseInt(pMonth);
        const y = parseInt(pYear);
        if (!isNaN(m) && !isNaN(y)) {
            const sDate = `${y}-${String(m + 1).padStart(2, '0')}-01`;
            const lastDay = new Date(y, m + 1, 0).getDate();
            const eDate = `${y}-${String(m + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
            
            setStartDate(sDate);
            setEndDate(eDate);
        }
    }
  }, [searchParams]);

  // Reset page when filter changes
  useEffect(() => {
      setCurrentPage(1);
  }, [selectedAccountId, startDate, endDate]);

  // Performance Optimization: Calculate Initial Balance asynchronously via Dexie
  // This avoids iterating through the entire history array on the main thread
  useEffect(() => {
    if (!selectedAccountId) {
        setStartBalance(0);
        return;
    }

    const calculateAsyncBalance = async () => {
        setIsLoadingBalance(true);
        try {
            // Fetch all transactions BEFORE the start date for this account
            // Using DB direct access allows indexed queries if configured, 
            // or at least offloads some filtering logic if using specific Dexie methods.
            // Note: Dexie `where` clauses are cleaner.
            
            const prevTxs = await db.transactions
                .where('date')
                .below(startDate)
                .filter(t => t.debitAccountId === selectedAccountId || t.creditAccountId === selectedAccountId)
                .toArray();

            let balance = 0;
            for (const t of prevTxs) {
                if (t.debitAccountId === selectedAccountId) balance += t.amount;
                if (t.creditAccountId === selectedAccountId) balance -= t.amount;
            }
            setStartBalance(balance);
        } catch (e) {
            console.error("Failed to calc balance", e);
        } finally {
            setIsLoadingBalance(false);
        }
    };

    calculateAsyncBalance();
  }, [selectedAccountId, startDate, transactions]); // Re-run if transactions change to keep in sync

  const handlePrint = () => {
    if (!selectedAccountId) return alert("Selecione uma conta para imprimir.");
    window.print();
  };

  const selectedAccountInfo = accounts.find(a => a.id === selectedAccountId);

  // Memoize the rows generation only for the CURRENT period
  const ledgerRows = useMemo(() => {
    if (!selectedAccountId) return [];

    // Get period transactions from the Context (already loaded)
    // Since we only filter a small range (one month usually), this is fast.
    const periodTx = transactions
      .filter(t => t.date >= startDate && t.date <= endDate)
      .filter(t => t.debitAccountId === selectedAccountId || t.creditAccountId === selectedAccountId)
      .sort((a, b) => a.date.localeCompare(b.date));

    let runningBalance = startBalance;

    return periodTx.map(t => {
       const debit = t.debitAccountId === selectedAccountId ? t.amount : 0;
       const credit = t.creditAccountId === selectedAccountId ? t.amount : 0;
       runningBalance = runningBalance + debit - credit;

       // Determine Contra Account
       let contraAccountName = "---";
       
       if (t.batchId) {
           contraAccountName = "Lançamento Múltiplo (Lote)";
       } else {
           const contraId = debit > 0 ? t.creditAccountId : t.debitAccountId;
           const contraAcc = accounts.find(a => a.id === contraId);
           if (contraAcc) contraAccountName = `${contraAcc.code} - ${contraAcc.name}`;
       }

       // Cost Center
       const cc = t.costCenterId ? costCenters.find(c => c.id === t.costCenterId) : null;
       
       return {
         ...t,
         debit,
         credit,
         balance: runningBalance,
         contraAccountName,
         ccName: cc ? `${cc.code} - ${cc.name}` : ''
       };
    });
  }, [selectedAccountId, startDate, endDate, transactions, accounts, costCenters, startBalance]);

  // Pagination Slice
  const totalPages = Math.ceil(ledgerRows.length / itemsPerPage);
  const paginatedRows = ledgerRows.slice(
      (currentPage - 1) * itemsPerPage,
      currentPage * itemsPerPage
  );

  return (
    <div className="flex flex-col h-full bg-white dark:bg-slate-800 shadow-xl border border-slate-200 dark:border-slate-700 rounded-xl transition-all duration-300 animate-slide-up overflow-hidden print-area">
       
       {/* Hidden Print Header */}
       <div className="hidden print-header p-4">
        <h1 className="text-2xl font-bold text-black uppercase">Razão Analítico</h1>
        {selectedAccountInfo && (
            <div className="mb-2">
                <span className="font-mono font-bold text-lg">{selectedAccountInfo.code}</span> - <span className="text-lg">{selectedAccountInfo.name}</span>
            </div>
        )}
        <p className="text-sm text-gray-600">
           Período: {new Date(startDate).toLocaleDateString('pt-BR')} até {new Date(endDate).toLocaleDateString('pt-BR')}
        </p>
      </div>

       <div className="p-6 border-b border-slate-200 dark:border-slate-700 bg-gradient-to-r from-slate-50 to-white dark:from-slate-900 dark:to-slate-800">
         <div className="flex flex-col md:flex-row gap-6 items-end">
            <div className="flex-1 w-full">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="md:col-span-1 transform transition-all hover:scale-[1.01]">
                    <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-2 uppercase tracking-wide">Conta Analítica</label>
                    <div className="relative">
                        <select 
                        className="w-full pl-3 pr-8 py-2.5 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-app-blue outline-none font-mono shadow-sm"
                        value={selectedAccountId}
                        onChange={e => setSelectedAccountId(e.target.value)}
                        >
                        <option value="">Selecione uma conta...</option>
                        {analyticalAccounts.map(a => (
                            <option key={a.id} value={a.id}>{a.code} - {a.name}</option>
                        ))}
                        </select>
                    </div>
                    </div>
                    <div className="flex gap-4 md:col-span-2">
                    <div className="flex-1">
                        <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-2 uppercase tracking-wide">Data Inicial</label>
                        <input 
                            type="date" 
                            className="w-full px-3 py-2.5 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-app-blue outline-none shadow-sm"
                            value={startDate}
                            onChange={e => setStartDate(e.target.value)}
                        />
                    </div>
                    <div className="flex-1">
                        <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-2 uppercase tracking-wide">Data Final</label>
                        <input 
                            type="date" 
                            className="w-full px-3 py-2.5 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-app-blue outline-none shadow-sm"
                            value={endDate}
                            onChange={e => setEndDate(e.target.value)}
                        />
                    </div>
                    </div>
                </div>
            </div>
            
            <button 
                onClick={handlePrint}
                className="mb-0.5 flex items-center px-4 py-2.5 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-600 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 shadow-sm transition-colors"
                title="Imprimir Razão"
            >
                <Printer size={18} />
            </button>
         </div>
       </div>

       <div className="flex-1 overflow-auto custom-scrollbar p-0 bg-slate-50/50 dark:bg-slate-900/50">
          {!selectedAccountId ? (
            <div className="h-full flex flex-col items-center justify-center text-slate-400 dark:text-slate-600 animate-pulse-soft">
               <div className="bg-white dark:bg-slate-800 p-6 rounded-full shadow-lg mb-4">
                 <Wallet size={48} className="text-app-blue opacity-80" />
               </div>
               <p className="text-lg font-medium">Selecione uma conta para visualizar o razão</p>
               <p className="text-sm opacity-70">Acompanhe toda a movimentação detalhada.</p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead className="bg-white dark:bg-slate-800 sticky top-0 z-10 shadow-md">
                 <tr>
                   <th className="py-4 px-4 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider border-b border-slate-200 dark:border-slate-700 w-28">Data</th>
                   <th className="py-4 px-4 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider border-b border-slate-200 dark:border-slate-700">Histórico / Contrapartida</th>
                   <th className="py-4 px-4 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider border-b border-slate-200 dark:border-slate-700 w-32">Centro Custo</th>
                   <th className="py-4 px-4 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider border-b border-slate-200 dark:border-slate-700 text-right w-28">Débito</th>
                   <th className="py-4 px-4 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider border-b border-slate-200 dark:border-slate-700 text-right w-28">Crédito</th>
                   <th className="py-4 px-4 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider border-b border-slate-200 dark:border-slate-700 text-right w-28 bg-slate-50 dark:bg-slate-800">Saldo</th>
                 </tr>
              </thead>
              <tbody className="text-xs">
                 {currentPage === 1 && (
                     <tr className="bg-yellow-50 dark:bg-yellow-900/10 font-bold text-slate-700 dark:text-slate-300">
                        <td className="py-3 px-4 border-b border-yellow-100 dark:border-yellow-900/20" colSpan={3}>
                            {isLoadingBalance ? 'Calculando saldo anterior...' : 'SALDO ANTERIOR'}
                        </td>
                        <td className="py-3 px-4 text-right border-b border-yellow-100 dark:border-yellow-900/20"></td>
                        <td className="py-3 px-4 text-right border-b border-yellow-100 dark:border-yellow-900/20"></td>
                        <td className="py-3 px-4 text-right font-mono text-slate-800 dark:text-slate-200 border-b border-yellow-100 dark:border-yellow-900/20">
                            {!isLoadingBalance && (
                                <>
                                    {formatCurrency(Math.abs(startBalance || 0))} {startBalance > 0 ? 'D' : 'C'}
                                </>
                            )}
                        </td>
                     </tr>
                 )}
                 {!isLoadingBalance && ledgerRows.length === 0 ? (
                    <tr>
                       <td colSpan={6} className="py-12 text-center text-slate-400 dark:text-slate-500 italic">
                          <div className="flex flex-col items-center">
                             <Search size={32} className="mb-2 opacity-50"/>
                             Sem movimentação no período.
                          </div>
                       </td>
                    </tr>
                 ) : (
                   paginatedRows.map(row => (
                      <tr key={row.id} className="border-b border-slate-100 dark:border-slate-800 hover:bg-white dark:hover:bg-slate-800 transition-colors group">
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-400 font-mono align-top">
                          {new Date(row.date).toLocaleDateString('pt-BR')}
                        </td>
                        <td className="py-3 px-4 text-slate-800 dark:text-slate-200 align-top">
                          <div className="font-medium flex items-center">
                            {row.description}
                            {row.batchId && (
                              <span title="Parte de lote" className="flex items-center">
                                <Layers size={12} className="ml-2 text-purple-500" />
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1">
                             <ArrowRight size={10} />
                             Contrapartida: <span className="font-semibold text-slate-600 dark:text-slate-300">{row.contraAccountName}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-500 dark:text-slate-400 align-top">
                           {row.ccName && (
                               <span className="inline-block px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-[10px]">
                                   {row.ccName}
                               </span>
                           )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-app-blue dark:text-blue-400 align-top group-hover:font-bold">
                          {row.debit > 0 ? formatCurrency(row.debit) : ''}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-app-red dark:text-red-400 align-top group-hover:font-bold">
                          {row.credit > 0 ? formatCurrency(row.credit) : ''}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-medium bg-slate-50 dark:bg-slate-800/50 text-slate-800 dark:text-slate-200 align-top">
                          {formatCurrency(Math.abs(row.balance))} {row.balance > 0 ? 'D' : 'C'}
                        </td>
                      </tr>
                   ))
                 )}
              </tbody>
            </table>
          )}
       </div>

        {/* Pagination Controls */}
        {totalPages > 1 && (
        <div className="p-3 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex justify-between items-center">
             <div className="text-xs text-slate-500 dark:text-slate-400">
                 Página {currentPage} de {totalPages} ({ledgerRows.length} itens)
             </div>
             <div className="flex gap-2">
                 <button 
                    disabled={currentPage === 1}
                    onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                    className="p-1.5 rounded bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 disabled:opacity-50 hover:bg-slate-100 dark:hover:bg-slate-600"
                 >
                    <ChevronLeft size={16} />
                 </button>
                 <button 
                    disabled={currentPage === totalPages}
                    onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                    className="p-1.5 rounded bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 disabled:opacity-50 hover:bg-slate-100 dark:hover:bg-slate-600"
                 >
                    <ChevronRight size={16} />
                 </button>
             </div>
        </div>
      )}
    </div>
  );
};