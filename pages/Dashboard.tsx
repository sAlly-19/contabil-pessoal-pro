import React, { useMemo } from 'react';
import { useAccounting } from '../context/AccountingContext';
import { AccountType } from '../types';
import { formatCurrency } from '../utils';
import { TrendingUp, TrendingDown, DollarSign, Activity, ArrowRight, PieChart } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const Dashboard: React.FC = () => {
  const { accounts, transactions } = useAccounting();
  const navigate = useNavigate();

  // --- Dynamic Account Discovery ---
  
  const assetRoot = accounts.find(a => a.type === AccountType.ASSET && a.level === 1);
  const liabilityRoot = accounts.find(a => a.type === AccountType.LIABILITY && a.level === 1);

  // Dynamic search for "Circulante" (Current) group, fallback to first child
  const currentAssetGroup = accounts.find(a => 
      a.parentId === assetRoot?.id && a.name.toLowerCase().includes('circulante')
  ) || accounts.find(a => a.parentId === assetRoot?.id);

  const currentLiabilityGroup = accounts.find(a => 
      a.parentId === liabilityRoot?.id && a.name.toLowerCase().includes('circulante')
  ) || accounts.find(a => a.parentId === liabilityRoot?.id);

  const currentAssetCode = currentAssetGroup ? currentAssetGroup.code : 'X.X';
  const currentLiabilityCode = currentLiabilityGroup ? currentLiabilityGroup.code : 'X.X';

  // For Cash Flow: Look for "Caixa" or "Equivalentes" in the current assets
  const cashGroup = accounts.find(a => 
      a.parentId === currentAssetGroup?.id && 
      (a.name.toLowerCase().includes('caixa') || a.name.toLowerCase().includes('equivalentes') || a.name.toLowerCase().includes('disponível'))
  ) || accounts.find(a => a.parentId === currentAssetGroup?.id);

  const cashCodePrefix = cashGroup ? cashGroup.code : 'X.X.X'; 

  // --- Calculations ---

  const getBalance = (filter: (a: any) => boolean) => {
    const targetAccounts = accounts.filter(filter);
    const targetIds = targetAccounts.map(a => a.id);
    let bal = 0;
    transactions.forEach(t => {
      if (targetIds.includes(t.debitAccountId)) bal += t.amount;
      if (targetIds.includes(t.creditAccountId)) bal -= t.amount;
    });
    return bal;
  };

  // KPI Calculations
  const totalAssets = getBalance(a => a.type === AccountType.ASSET);
  const totalLiabilities = Math.abs(getBalance(a => a.type === AccountType.LIABILITY));
  // Total Equity is rarely used directly in dashboard summaries, but calculated here
  const totalEquity = Math.abs(getBalance(a => a.type === AccountType.EQUITY));

  // Dynamic Filters based on discovered codes
  const currentAssets = getBalance(a => a.code.startsWith(currentAssetCode) && a.isAnalytical); 
  const currentLiabilities = Math.abs(getBalance(a => a.code.startsWith(currentLiabilityCode) && a.isAnalytical));
  
  const liquidityRatio = currentLiabilities > 0 ? (currentAssets / currentLiabilities) : 0;
  
  const totalRevenue = Math.abs(getBalance(a => a.type === AccountType.REVENUE));
  const totalExpense = getBalance(a => a.type === AccountType.EXPENSE);
  const result = totalRevenue - totalExpense;

  // --- Projected Cash Flow Calculation (Simplified) ---
  const projectionData = useMemo(() => {
     if (cashCodePrefix === 'X.X.X') return [];

     // 1. Current Liquid Balance based on dynamic cashCodePrefix
     let currentLiquid = getBalance(a => a.code.startsWith(cashCodePrefix) && a.isAnalytical);
     
     // 2. Identify Recurring Transactions
     const recurring = transactions.filter(t => t.isRecurring);
     
     // 3. Project 6 Months
     const today = new Date();
     const months = [];
     
     for (let i = 0; i < 6; i++) {
        const futureDate = new Date(today.getFullYear(), today.getMonth() + i, 1);
        const monthLabel = futureDate.toLocaleDateString('pt-BR', { month: 'short' });
        
        // Sum recurring effect
        let monthlyEffect = 0;
        recurring.forEach(t => {
            const debAcc = accounts.find(a => a.id === t.debitAccountId);
            const credAcc = accounts.find(a => a.id === t.creditAccountId);
            
            // If Debit is Cash, Balance Increases
            // If Credit is Cash, Balance Decreases
            if (debAcc?.code.startsWith(cashCodePrefix)) monthlyEffect += t.amount;
            if (credAcc?.code.startsWith(cashCodePrefix)) monthlyEffect -= t.amount;
        });

        // Accumulate
        currentLiquid += monthlyEffect;
        months.push({ label: monthLabel, value: currentLiquid });
     }
     
     return months;
  }, [accounts, transactions, cashCodePrefix]);

  // SVG Chart Helper
  const chartPoints = useMemo(() => {
     if (projectionData.length === 0) return '';
     
     // Guard: If all values are 0 (empty state)
     if (projectionData.every(p => p.value === 0)) return '';

     const max = Math.max(...projectionData.map(d => d.value)) * 1.1; // Add padding
     const min = Math.min(0, ...projectionData.map(d => d.value)); // Allow negatives
     const range = max - min || 1; // Prevent division by zero
     
     return projectionData.map((d, i) => {
         const x = (i / (projectionData.length - 1)) * 100;
         const y = 100 - ((d.value - min) / range) * 100;
         return `${x},${y}`;
     }).join(' ');
  }, [projectionData]);

  // Drill down handlers
  const goToBalance = (filter: string) => navigate(`/balancete?filter=${filter}`);

  const hasData = transactions.length > 0;

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <h2 className="text-xl font-bold text-slate-800 dark:text-white">Dashboard Contábil</h2>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div 
            onClick={() => goToBalance('1')}
            className="bg-white dark:bg-slate-800 p-4 rounded-lg shadow-sm border border-slate-200 dark:border-slate-700 cursor-pointer hover:shadow-md transition-all group"
        >
          <div className="flex items-center justify-between">
             <span className="text-sm font-medium text-slate-500 dark:text-slate-400 group-hover:text-app-blue">Ativo Total</span>
             <DollarSign size={20} className="text-app-blue" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2">{formatCurrency(totalAssets)}</p>
        </div>

        <div 
            onClick={() => goToBalance('2')}
            className="bg-white dark:bg-slate-800 p-4 rounded-lg shadow-sm border border-slate-200 dark:border-slate-700 cursor-pointer hover:shadow-md transition-all group"
        >
          <div className="flex items-center justify-between">
             <span className="text-sm font-medium text-slate-500 dark:text-slate-400 group-hover:text-red-500">Passivo Total</span>
             <TrendingDown size={20} className="text-red-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2">{formatCurrency(totalLiabilities)}</p>
        </div>

        <div className="bg-white dark:bg-slate-800 p-4 rounded-lg shadow-sm border border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between">
             <span className="text-sm font-medium text-slate-500 dark:text-slate-400">Liquidez Corrente</span>
             <Activity size={20} className="text-green-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2">{liquidityRatio.toFixed(2)}</p>
          <p className="text-xs text-slate-500">Base: {currentAssetGroup?.name || 'Circulante'} / {currentLiabilityGroup?.name || 'Circulante'}</p>
        </div>

        <div className="bg-white dark:bg-slate-800 p-4 rounded-lg shadow-sm border border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between">
             <span className="text-sm font-medium text-slate-500 dark:text-slate-400">Resultado Acumulado</span>
             <TrendingUp size={20} className={result >= 0 ? "text-green-500" : "text-red-500"} />
          </div>
          <p className={`text-2xl font-bold mt-2 ${result >= 0 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"}`}>
            {formatCurrency(result)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* Simplified Cash Flow / Result View */}
        <div className="bg-white dark:bg-slate-800 p-6 rounded-lg shadow-sm border border-slate-200 dark:border-slate-700">
          <h3 className="text-lg font-bold text-slate-800 dark:text-white mb-4">Resumo do Resultado (DRE Simplificada)</h3>
          <div className="space-y-4">
             <div onClick={() => goToBalance('3')} className="flex justify-between items-center border-b border-slate-100 dark:border-slate-700 pb-2 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/50 p-1 rounded">
               <span className="text-slate-600 dark:text-slate-300">Receitas</span>
               <div className="flex items-center gap-2">
                 <span className="font-mono text-app-blue dark:text-blue-400">{formatCurrency(totalRevenue)}</span>
                 <ArrowRight size={12} className="text-slate-400"/>
               </div>
             </div>
             <div onClick={() => goToBalance('4')} className="flex justify-between items-center border-b border-slate-100 dark:border-slate-700 pb-2 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/50 p-1 rounded">
               <span className="text-slate-600 dark:text-slate-300">Despesas</span>
               <div className="flex items-center gap-2">
                <span className="font-mono text-red-600 dark:text-red-400">({formatCurrency(totalExpense)})</span>
                <ArrowRight size={12} className="text-slate-400"/>
               </div>
             </div>
             <div className="flex justify-between items-center pt-2 font-bold p-1">
               <span className="text-slate-800 dark:text-white">Lucro/Prejuízo Líquido</span>
               <span className={`font-mono ${result >= 0 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"}`}>
                  {formatCurrency(result)}
               </span>
             </div>
          </div>
        </div>

        {/* Projected Cash Flow Chart */}
        <div className="bg-white dark:bg-slate-800 p-6 rounded-lg shadow-sm border border-slate-200 dark:border-slate-700 flex flex-col">
           <div className="mb-4">
               <h3 className="text-lg font-bold text-slate-800 dark:text-white">Fluxo de Caixa Projetado</h3>
               <p className="text-xs text-slate-500 dark:text-slate-400">Projeção de 6 meses ({cashGroup?.name || 'Disponibilidades'}).</p>
           </div>
           
           <div className="flex-1 flex items-end h-40 relative px-2">
                {!hasData || chartPoints === '' ? (
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-300 dark:text-slate-600">
                        <PieChart size={32} className="mb-2 opacity-50"/>
                        <span className="text-xs">Sem dados para projeção</span>
                    </div>
                ) : (
                    <>
                        {/* SVG Line */}
                        <svg className="absolute inset-0 w-full h-full overflow-visible" preserveAspectRatio="none">
                            <polyline 
                                fill="none" 
                                stroke="rgb(37, 99, 235)" 
                                strokeWidth="2" 
                                points={chartPoints} 
                                vectorEffect="non-scaling-stroke"
                            />
                            {/* Area fill */}
                            <polygon 
                                fill="rgba(37, 99, 235, 0.1)" 
                                stroke="none" 
                                points={`0,100 ${chartPoints} 100,100`} 
                                vectorEffect="non-scaling-stroke"
                            />
                        </svg>

                        {/* X Axis Labels */}
                        <div className="w-full flex justify-between absolute bottom-0 translate-y-6">
                            {projectionData.map((d, i) => (
                                <div key={i} className="text-[10px] text-slate-500 dark:text-slate-400 text-center w-8">
                                    {d.label}
                                </div>
                            ))}
                        </div>
                    </>
                )}
           </div>
           <div className="mt-8 flex justify-between text-xs text-slate-500 border-t border-slate-100 dark:border-slate-700 pt-2">
               <span>Hoje: {formatCurrency(projectionData[0]?.value || 0)}</span>
               <span>+6 Meses: {formatCurrency(projectionData[5]?.value || 0)}</span>
           </div>
        </div>
      </div>
    </div>
  );
};