import React, { useState, useEffect, useMemo } from 'react';
import { useAccounting } from '../context/AccountingContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, generateId, parseLocaleNumber, sortAccounts, parseCSVLine } from '../utils';
import { Save, List, Trash2, Edit2, Play, Search, X, Bookmark, Plus, CalendarClock, FileText, ArrowRightCircle, ArrowLeftCircle, Calendar, AlignLeft, DollarSign, Tag, AlertTriangle, Download, Upload, ChevronLeft, ChevronRight } from 'lucide-react';
import { Transaction, Account } from '../types';

// --- HELPER COMPONENTS ---

// 1. Generic Modal Wrapper
const Modal: React.FC<{ isOpen: boolean; onClose: () => void; title: string; children: React.ReactNode; size?: 'md' | 'lg' | 'xl' }> = ({ isOpen, onClose, title, children, size = 'lg' }) => {
  if (!isOpen) return null;
  
  const sizeClasses = {
      md: 'max-w-md',
      lg: 'max-w-2xl',
      xl: 'max-w-5xl'
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div className={`bg-white dark:bg-slate-900 rounded-xl shadow-2xl w-full ${sizeClasses[size]} flex flex-col max-h-[90vh] border border-slate-200 dark:border-slate-800`}>
        <div className="flex justify-between items-center p-5 border-b border-slate-100 dark:border-slate-800">
            <h3 className="text-lg font-bold text-slate-800 dark:text-white">{title}</h3>
            <button onClick={onClose} className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 transition-colors">
                <X size={20} />
            </button>
        </div>
        <div className="overflow-y-auto p-0 custom-scrollbar">
            {children}
        </div>
      </div>
    </div>
  );
};

// 2. Performant Account Select (Bug 6 Fix) using Datalist
const AccountSelect: React.FC<{ 
    label: string; 
    value: string; 
    onChange: (val: string) => void; 
    accounts: Account[];
    required?: boolean;
    colorAccent?: 'blue' | 'red';
}> = ({ label, value, onChange, accounts, required, colorAccent = 'blue' }) => {
    // We use a datalist ID based on the label to be unique enough
    const listId = `list-${label.replace(/\s/g, '-')}-${colorAccent}`;
    
    // Find selected account to show pretty name if needed, or handle input logic
    const selectedAcc = accounts.find(a => a.id === value);
    const [inputValue, setInputValue] = useState(selectedAcc ? `${selectedAcc.code} - ${selectedAcc.name}` : '');

    // Sync external value changes
    useEffect(() => {
        const found = accounts.find(a => a.id === value);
        if (found) setInputValue(`${found.code} - ${found.name}`);
        else if (!value) setInputValue('');
    }, [value, accounts]);

    const handleInput = (e: React.ChangeEvent<HTMLInputElement>) => {
        const val = e.target.value;
        setInputValue(val);
        
        // Try to find exact match by Code or Name to set ID
        // This splits "1.1.01 - Caixa" to find matching account
        const match = accounts.find(a => 
            val === `${a.code} - ${a.name}` || 
            val === a.code || 
            val === a.name
        );
        
        if (match) {
            onChange(match.id);
        } else if (val === '') {
            onChange('');
        }
        // If partial text, we don't set ID yet (let user finish typing or selecting)
    };

    const handleBlur = () => {
        // On blur, if no valid ID selected, revert or clear
        const match = accounts.find(a => a.id === value);
        if (match) {
             setInputValue(`${match.code} - ${match.name}`);
        } else {
             // If user typed something invalid, clear it
             setInputValue('');
             onChange('');
        }
    };

    const borderColor = colorAccent === 'red' 
        ? 'focus:border-app-red focus:ring-app-red/20' 
        : 'focus:border-app-blue focus:ring-app-blue/20';

    const bgBadge = colorAccent === 'red' ? 'text-app-red' : 'text-app-blue';

    return (
        <div>
            <label className={`text-xs font-bold uppercase mb-1 block ${bgBadge}`}>
                {label}
            </label>
            <input 
                list={listId}
                required={required}
                value={inputValue}
                onChange={handleInput}
                onBlur={handleBlur}
                placeholder="Selecione ou digite..."
                className={`w-full p-3 border border-slate-300 dark:border-slate-700 rounded-lg dark:bg-slate-950 dark:text-white text-sm outline-none focus:ring-4 transition-all ${borderColor}`}
            />
            <datalist id={listId}>
                {accounts.map(a => (
                    <option key={a.id} value={`${a.code} - ${a.name}`}>
                         [{a.accountNumber}] {a.nature}
                    </option>
                ))}
            </datalist>
        </div>
    );
};

// 3. Currency Input (Bug 1 Fix)
const CurrencyInput: React.FC<{
    value: string;
    onChange: (val: string) => void;
    placeholder?: string;
    className?: string;
}> = ({ value, onChange, placeholder, className }) => {
    
    // Internal handler to allow typing formatting chars
    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        // Allow digits, commas, dots, minus
        const validChars = e.target.value.replace(/[^0-9.,-]/g, '');
        onChange(validChars);
    };

    return (
        <input 
            type="text" 
            inputMode="decimal"
            value={value} 
            onChange={handleChange} 
            placeholder={placeholder} 
            className={className} 
        />
    );
};


// 4. New Entry Form
const NewEntryForm: React.FC<{ 
  initialData?: Partial<Transaction>, 
  onSuccess: (newIds?: string[]) => void,
  onCancel: () => void
}> = ({ initialData, onSuccess, onCancel }) => {
  const { accounts, costCenters, standardEntries, addTransaction, updateTransaction, bulkAddTransactions, transactions, deleteTransaction } = useAccounting();
  const toast = useToast();
  
  const [entryMode, setEntryMode] = useState<'simple' | 'split'>('simple');
  const [splitType, setSplitType] = useState<'debit' | 'credit'>('credit');

  const [date, setDate] = useState(new Date().toISOString().substring(0, 10));
  const [debitId, setDebitId] = useState('');
  const [creditId, setCreditId] = useState('');
  // Bug 1 Fix: Amount as string to handle "1.000,00"
  const [amount, setAmount] = useState(''); 
  const [history, setHistory] = useState('');
  const [ccId, setCcId] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  
  const [baseAccountId, setBaseAccountId] = useState('');
  // Bug 1 Fix: Split amounts as strings
  const [splitEntries, setSplitEntries] = useState<Array<{id?: string, accountId: string, amount: string, memo: string, ccId: string}>>([
    { accountId: '', amount: '', memo: '', ccId: '' },
    { accountId: '', amount: '', memo: '', ccId: '' }
  ]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [batchIdEditing, setBatchIdEditing] = useState<string | null>(null);

  // Bug 6 Fix: Memoize accounts list to prevent re-renders
  const analyticalAccounts = useMemo(() => sortAccounts(accounts.filter(a => a.isAnalytical)), [accounts]);
  
  const isEditMode = !!initialData?.id;

  // Initialize
  useEffect(() => {
    if (initialData) {
        setDate(initialData.date || new Date().toISOString().substring(0, 10));
        setIsRecurring(initialData.isRecurring || false);

        if (initialData.batchId) {
            setBatchIdEditing(initialData.batchId);
            setEntryMode('split');
            
            const batchTxs = transactions.filter(t => t.batchId === initialData.batchId);
            
            if (batchTxs.length > 0) {
                const debitCounts: Record<string, number> = {};
                const creditCounts: Record<string, number> = {};
                batchTxs.forEach(t => {
                   debitCounts[t.debitAccountId] = (debitCounts[t.debitAccountId] || 0) + 1;
                   creditCounts[t.creditAccountId] = (creditCounts[t.creditAccountId] || 0) + 1;
                });
                
                const uniqueDebits = Object.keys(debitCounts);
                const uniqueCredits = Object.keys(creditCounts);
                
                if (uniqueDebits.length === 1 && uniqueCredits.length >= 1) {
                    setSplitType('credit'); // 1 Debit Base
                    setBaseAccountId(uniqueDebits[0]);
                    setSplitEntries(batchTxs.map(t => ({
                        id: t.id, 
                        accountId: t.creditAccountId, 
                        amount: formatCurrency(t.amount).replace('R$', '').trim(), // Convert back to locale string for editing
                        memo: t.description, 
                        ccId: t.costCenterId || ''
                    })));
                } else {
                    setSplitType('debit'); // 1 Credit Base
                    setBaseAccountId(uniqueCredits[0]);
                    setSplitEntries(batchTxs.map(t => ({
                        id: t.id, 
                        accountId: t.debitAccountId, 
                        amount: formatCurrency(t.amount).replace('R$', '').trim(), 
                        memo: t.description, 
                        ccId: t.costCenterId || ''
                    })));
                }
                setHistory(batchTxs[0].description);
            }
        } else {
            setEntryMode('simple');
            setDebitId(initialData.debitAccountId || '');
            setCreditId(initialData.creditAccountId || '');
            // Convert existing number to locale string
            setAmount(initialData.amount ? formatCurrency(initialData.amount).replace('R$', '').trim() : '');
            setHistory(initialData.description || '');
            setCcId(initialData.costCenterId || '');
        }
    }
  }, [initialData]);

  const getTotalSplit = () => splitEntries.reduce((acc, curr) => acc + (parseLocaleNumber(curr.amount) || 0), 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    let createdIds: string[] = [];

    try {
      if (entryMode === 'simple') {
        const val = parseLocaleNumber(amount); // Bug 1 Fix: Use robust parser
        if (isNaN(val) || val <= 0) throw new Error('Valor inválido');
        
        const payload = { date, description: history, amount: val, debitAccountId: debitId, creditAccountId: creditId, costCenterId: ccId || undefined, isRecurring };

        if (isEditMode && initialData?.id) {
          // If checking editing, we might need to verify if it WAS a batch before
          if (initialData.batchId) {
              await deleteTransaction(initialData.id); // Delete old batch context handles siblings
              const newId = await addTransaction(payload); // Create as new single
              createdIds.push(newId);
          } else {
              await updateTransaction(initialData.id, payload);
              createdIds.push(initialData.id);
          }
          toast('Atualizado com sucesso!', 'success');
        } else {
          const newId = await addTransaction(payload);
          createdIds.push(newId);
          toast('Salvo com sucesso!', 'success');
        }
      } else {
        // SPLIT MODE
        if (!baseAccountId) throw new Error('Conta Base obrigatória');
        if (Math.abs(getTotalSplit()) <= 0) throw new Error('Valor total deve ser diferente de zero');

        const batchId = batchIdEditing || generateId();
        const txs: any[] = [];

        // Bug 3 Fix: Explicitly delete previous batch data before recreating
        if (batchIdEditing && initialData?.id) {
             // The context's deleteTransaction handles deleting all siblings if batchId matches
             await deleteTransaction(initialData.id); 
        }

        for (const entry of splitEntries) {
            const val = parseLocaleNumber(entry.amount);
            // Bug 4 Fix: Allow negative values, check only for NaN or missing account
            if (!entry.accountId || isNaN(val)) continue;
            
            txs.push({
                date, 
                description: entry.memo || history, 
                amount: val,
                debitAccountId: splitType === 'credit' ? baseAccountId : entry.accountId,
                creditAccountId: splitType === 'credit' ? entry.accountId : baseAccountId,
                costCenterId: entry.ccId || ccId || undefined, 
                isRecurring, 
                batchId
            });
        }
        if (txs.length === 0) throw new Error('Nenhuma linha válida no rateio');
        
        createdIds = await bulkAddTransactions(txs);
        toast('Lote salvo com sucesso!', 'success');
      }
      onSuccess(createdIds);
    } catch (e: any) {
      toast(e.message, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTemplateSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
      const t = standardEntries.find(s => s.id === e.target.value);
      if(t) {
          setEntryMode('simple');
          setDebitId(t.debitAccountId); setCreditId(t.creditAccountId); setHistory(t.description);
          if(t.defaultAmount) setAmount(formatCurrency(t.defaultAmount).replace('R$', '').trim());
      }
  };

  return (
    <form onSubmit={handleSubmit} className="p-6 space-y-6 bg-slate-50/50 dark:bg-slate-950/30">
        
        {/* Toggle Mode */}
        {!batchIdEditing && (
            <div className="flex justify-center mb-6">
                <div className="bg-slate-200 dark:bg-slate-800 p-1 rounded-lg flex shadow-inner">
                    <button type="button" onClick={() => setEntryMode('simple')} className={`px-4 py-1.5 text-sm rounded-md transition-all ${entryMode === 'simple' ? 'bg-white dark:bg-slate-700 shadow text-app-blue dark:text-white font-bold' : 'text-slate-500'}`}>Simples</button>
                    <button type="button" onClick={() => setEntryMode('split')} className={`px-4 py-1.5 text-sm rounded-md transition-all ${entryMode === 'split' ? 'bg-white dark:bg-slate-700 shadow text-app-blue dark:text-white font-bold' : 'text-slate-500'}`}>Múltiplo (Lote)</button>
                </div>
            </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
                <label className="text-xs font-bold text-slate-500 uppercase flex items-center gap-1 mb-1">
                    <Calendar size={12}/> Data do Fato
                </label>
                <input type="date" required value={date} onChange={e=>setDate(e.target.value)} className="w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-lg dark:bg-slate-950 dark:text-white focus:ring-2 focus:ring-app-blue outline-none" />
            </div>
            {entryMode === 'simple' && (
               <div>
                  <label className="text-xs font-bold text-slate-500 uppercase flex items-center gap-1 mb-1">
                      <DollarSign size={12}/> Valor Total (R$)
                  </label>
                  <CurrencyInput 
                      value={amount} 
                      onChange={setAmount} 
                      placeholder="0,00"
                      className="w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-lg dark:bg-slate-950 dark:text-white font-mono text-lg font-bold tracking-wide focus:ring-2 focus:ring-app-blue outline-none"
                  />
               </div>
            )}
             {entryMode === 'split' && !isEditMode && (
                <div>
                    <label className="text-xs font-bold text-slate-500 uppercase flex items-center gap-1 mb-1">
                        <Bookmark size={12}/> Modelo
                    </label>
                    <select onChange={handleTemplateSelect} className="w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-lg dark:bg-slate-950 dark:text-white outline-none">
                        <option value="">Carregar modelo...</option>
                        {standardEntries.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                </div>
            )}
        </div>

        {/* --- SIMPLE MODE UI --- */}
        {entryMode === 'simple' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Bug 6 Fix: Use AccountSelect */}
                <div className="p-4 bg-white dark:bg-slate-900 rounded-lg border-l-4 border-l-app-red shadow-sm border border-slate-200 dark:border-slate-800">
                    <AccountSelect 
                        label="Origem (Saiu de / Crédito)"
                        value={creditId}
                        onChange={setCreditId}
                        accounts={analyticalAccounts}
                        required
                        colorAccent='red'
                    />
                </div>

                <div className="p-4 bg-white dark:bg-slate-900 rounded-lg border-l-4 border-l-app-blue shadow-sm border border-slate-200 dark:border-slate-800">
                    <AccountSelect 
                        label="Destino (Entrou em / Débito)"
                        value={debitId}
                        onChange={setDebitId}
                        accounts={analyticalAccounts}
                        required
                        colorAccent='blue'
                    />
                </div>
            </div>
        )}

        {/* --- SPLIT MODE UI --- */}
        {entryMode === 'split' && (
            <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm">
                <div className="flex flex-col md:flex-row gap-4 mb-4 items-center">
                    <div className="w-full md:w-1/3">
                        <label className="text-xs font-bold text-slate-500 uppercase mb-1 block">Tipo de Rateio</label>
                        <select value={splitType} onChange={e=>setSplitType(e.target.value as any)} className="w-full p-2 border rounded text-sm dark:bg-slate-950 dark:border-slate-700 dark:text-white">
                            <option value="credit">1 Débito (Base) / Vários Créditos</option>
                            <option value="debit">1 Crédito (Base) / Vários Débitos</option>
                        </select>
                    </div>
                    <div className="w-full md:w-2/3">
                        <AccountSelect 
                            label="Conta Base (Total)"
                            value={baseAccountId}
                            onChange={setBaseAccountId}
                            accounts={analyticalAccounts}
                            required
                        />
                    </div>
                </div>
                
                <div className="space-y-2 max-h-60 overflow-auto pr-1">
                    <label className="text-xs font-bold text-slate-500 uppercase block mb-1">Contas de Rateio</label>
                    {splitEntries.map((entry, idx) => (
                        <div key={idx} className="flex gap-2 items-center bg-slate-50 dark:bg-slate-800/30 p-2 rounded border border-slate-100 dark:border-slate-800">
                            <div className="flex-1">
                                <AccountSelect 
                                    label="" // Hide Label for rows
                                    value={entry.accountId}
                                    onChange={(val) => {
                                        const copy = [...splitEntries]; copy[idx].accountId = val; setSplitEntries(copy);
                                    }}
                                    accounts={analyticalAccounts}
                                />
                            </div>
                            <CurrencyInput 
                                value={entry.amount} 
                                onChange={(val) => {
                                    const copy = [...splitEntries]; copy[idx].amount = val; setSplitEntries(copy);
                                }} 
                                className="w-24 p-2.5 border rounded-lg text-sm dark:bg-slate-950 dark:border-slate-700 dark:text-white font-mono text-right"
                            />
                            <button type="button" onClick={()=>{
                                const copy = [...splitEntries]; copy.splice(idx, 1); setSplitEntries(copy);
                            }} className="text-slate-400 hover:text-red-500 p-2"><Trash2 size={16}/></button>
                        </div>
                    ))}
                    <button type="button" onClick={()=>setSplitEntries([...splitEntries, {accountId:'', amount:'', memo:'', ccId:''}])} className="text-xs text-app-blue font-bold flex items-center gap-1 mt-2 hover:underline">
                        <Plus size={14}/> Adicionar Linha
                    </button>
                </div>
                <div className="flex justify-end mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-sm font-bold text-slate-700 dark:text-slate-200">Total: {formatCurrency(getTotalSplit())}</span>
                </div>
            </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
                <label className="text-xs font-bold text-slate-500 uppercase flex items-center gap-1 mb-1">
                    <AlignLeft size={12}/> Histórico
                </label>
                <input type="text" required value={history} onChange={e=>setHistory(e.target.value)} placeholder="Ex: Pagamento de fatura..." className="w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-lg dark:bg-slate-950 dark:text-white focus:ring-2 focus:ring-app-blue outline-none"/>
            </div>
            <div>
                <label className="text-xs font-bold text-slate-500 uppercase flex items-center gap-1 mb-1">
                    <Tag size={12}/> Centro de Custo
                </label>
                <select value={ccId} onChange={e=>setCcId(e.target.value)} className="w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-lg dark:bg-slate-950 dark:text-white outline-none">
                    <option value="">Nenhum</option>
                    {costCenters.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
            </div>
        </div>

        <div className="flex items-center gap-2 pt-2">
            <input type="checkbox" id="rec" checked={isRecurring} onChange={e=>setIsRecurring(e.target.checked)} className="w-4 h-4 text-app-blue rounded focus:ring-app-blue"/>
            <label htmlFor="rec" className="text-sm text-slate-700 dark:text-slate-300 select-none cursor-pointer flex items-center gap-2">
                <CalendarClock size={16} className="text-slate-400"/>
                Recorrente
            </label>
            <div className="flex-1 text-right">
                {!isEditMode && <span className="text-xs text-slate-500 flex items-center justify-end gap-1 cursor-not-allowed opacity-50"><Bookmark size={12}/> Salvar como Modelo</span>}
            </div>
        </div>

        <div className="flex justify-end gap-3 pt-6 border-t border-slate-200 dark:border-slate-700">
            <button type="button" onClick={onCancel} className="px-5 py-2.5 text-slate-600 hover:bg-slate-200 rounded-lg dark:text-slate-300 dark:hover:bg-slate-700 font-medium transition-colors">Cancelar</button>
            <button type="submit" disabled={isSubmitting} className="px-6 py-2.5 bg-app-blue text-white rounded-lg hover:bg-blue-700 shadow-lg shadow-blue-500/30 flex items-center gap-2 font-bold transition-all active:scale-95">
                <Save size={18}/> {isEditMode ? 'Atualizar' : 'Registrar'}
            </button>
        </div>
    </form>
  );
};

// 3. Recurring Management Modal
const RecurringManager: React.FC<{ onClose: () => void, onEdit: (t: Transaction) => void }> = ({ onClose, onEdit }) => {
    const { transactions, accounts, bulkAddTransactions, deleteTransaction } = useAccounting();
    const toast = useToast();
    
    // Filter only recurring templates
    const recurringTxs = transactions.filter(t => t.isRecurring);

    // Bug 2 Fix: Advanced Date Calculation
    const calculateNextRecurringDate = (baseDateStr: string) => {
        const base = new Date(baseDateStr);
        // Get day of month (UTC to avoid timezone shift on just day portion if simpler, but usage is local usually)
        // Using getUTCDate() assumes stored string is YYYY-MM-DD
        const day = base.getUTCDate(); 
        const today = new Date();
        
        let targetYear = today.getFullYear();
        let targetMonth = today.getMonth(); // 0-11
        
        // If today is past the target day, move to next month
        if (today.getDate() > day) {
            targetMonth++;
            if (targetMonth > 11) {
                targetMonth = 0;
                targetYear++;
            }
        }
        
        // Handle end of month clamping (e.g. trying to set Feb 31 -> Feb 28/29)
        const daysInMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
        const finalDay = Math.min(day, daysInMonth);
        
        return new Date(targetYear, targetMonth, finalDay);
    };

    const handleGenerate = async (t: Transaction) => {
        try {
            const { id, createdAt, ...rest } = t;
            
            let txsToCreate: any[] = [];
            
            if (t.batchId) {
                const batchSiblings = transactions.filter(sib => sib.batchId === t.batchId);
                const newBatchId = generateId();
                txsToCreate = batchSiblings.map(({ id, createdAt, ...siblingRest }) => ({
                    ...siblingRest,
                    date: new Date().toISOString().substring(0, 10), // Use today
                    isRecurring: false,
                    batchId: newBatchId
                }));
            } else {
                txsToCreate.push({
                    ...rest,
                    date: new Date().toISOString().substring(0, 10),
                    isRecurring: false
                });
            }

            await bulkAddTransactions(txsToCreate);
            toast('Lançamento(s) gerado(s) para hoje!', 'success');
        } catch (e) {
            toast('Erro ao gerar lançamento.', 'error');
        }
    };

    const handleDelete = async (id: string) => {
        if(confirm("Excluir este modelo recorrente?")) {
            await deleteTransaction(id);
            toast("Modelo excluído.", "success");
        }
    }

    return (
        <div className="p-6">
            <div className="mb-4 bg-blue-50 dark:bg-blue-900/20 p-3 rounded border border-blue-100 dark:border-blue-800 text-sm text-blue-800 dark:text-blue-200">
                <p>Aqui você gerencia os modelos de lançamentos que se repetem. Clique em <strong>Gerar</strong> para lançar o movimento no mês atual.</p>
            </div>
            
            <div className="overflow-auto max-h-[60vh]">
                <table className="w-full text-left text-sm border-collapse">
                    <thead className="bg-slate-100 dark:bg-slate-800 sticky top-0">
                        <tr>
                            <th className="p-3 font-semibold dark:text-slate-200">Dia Venc.</th>
                            <th className="p-3 font-semibold dark:text-slate-200">Descrição</th>
                            <th className="p-3 font-semibold dark:text-slate-200">Contas</th>
                            <th className="p-3 font-semibold dark:text-slate-200 text-right">Valor</th>
                            <th className="p-3 font-semibold dark:text-slate-200 text-center">Ações</th>
                        </tr>
                    </thead>
                    <tbody>
                        {recurringTxs.length === 0 && (
                            <tr><td colSpan={5} className="p-4 text-center text-slate-500">Nenhuma recorrência cadastrada.</td></tr>
                        )}
                        {recurringTxs.map(t => {
                            const day = new Date(t.date).getUTCDate();
                            const nextDate = calculateNextRecurringDate(t.date);

                            return (
                                <tr key={t.id} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                    <td className="p-3">
                                        <div className="font-bold text-slate-700 dark:text-slate-300">Dia {day}</div>
                                        <div className="text-[10px] text-slate-400">Próx: {nextDate.toLocaleDateString('pt-BR')}</div>
                                    </td>
                                    <td className="p-3 dark:text-slate-200">
                                        {t.description}
                                        {t.batchId && <span className="ml-2 text-[10px] bg-purple-100 text-purple-700 px-1 rounded">Lote</span>}
                                    </td>
                                    <td className="p-3 text-xs text-slate-500">
                                        <div>D: {accounts.find(a=>a.id===t.debitAccountId)?.accountNumber}</div>
                                        <div>C: {accounts.find(a=>a.id===t.creditAccountId)?.accountNumber}</div>
                                    </td>
                                    <td className="p-3 text-right font-mono dark:text-slate-200">{formatCurrency(t.amount)}</td>
                                    <td className="p-3">
                                        <div className="flex justify-center gap-2">
                                            <button onClick={() => handleGenerate(t)} title="Gerar Agora" className="p-1.5 bg-green-100 text-green-700 rounded hover:bg-green-200"><Play size={14}/></button>
                                            <button onClick={() => { onEdit(t); onClose(); }} title="Editar Modelo" className="p-1.5 bg-blue-100 text-blue-700 rounded hover:bg-blue-200"><Edit2 size={14}/></button>
                                            <button onClick={() => handleDelete(t.id)} title="Excluir" className="p-1.5 bg-red-100 text-red-700 rounded hover:bg-red-200"><Trash2 size={14}/></button>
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
}

// 4. Import/Export Modal
const ImportExportModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
    const { transactions, accounts, bulkAddTransactions } = useAccounting();
    const [csvContent, setCsvContent] = useState('');
    const toast = useToast();

    const handleExport = () => {
        let csv = "data,historico,valor,conta_debito_codigo,conta_credito_codigo,recorrente\n";
        transactions.forEach(t => {
            const dbAcc = accounts.find(a => a.id === t.debitAccountId);
            const crAcc = accounts.find(a => a.id === t.creditAccountId);
            if (dbAcc && crAcc) {
                csv += `${t.date},"${t.description.replace(/"/g, '""')}",${t.amount},${dbAcc.code},${crAcc.code},${t.isRecurring ? '1' : '0'}\n`;
            }
        });
        const blob = new Blob([csv], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href = url; a.download = `lancamentos.csv`; a.click();
    };

    const handleImport = async () => {
        if (!csvContent.trim()) return toast("Cole o conteúdo CSV.", 'error');
        const lines = csvContent.trim().split('\n');
        const newTxs: any[] = [];
        const startIndex = lines[0].toLowerCase().includes('data') ? 1 : 0;

        for (let i = startIndex; i < lines.length; i++) {
            const line = lines[i].trim();
            if (!line) continue;
            const parts = parseCSVLine(line);
            if (parts.length < 5) continue;
            const [date, desc, amountStr, dbCode, crCode, isRecStr] = parts;
            const dbAcc = accounts.find(a => a.code === dbCode.trim());
            const crAcc = accounts.find(a => a.code === crCode.trim());
            if (dbAcc && crAcc) {
                newTxs.push({
                    date: date.trim(), description: desc.trim(), amount: parseLocaleNumber(amountStr),
                    debitAccountId: dbAcc.id, creditAccountId: crAcc.id, isRecurring: isRecStr?.trim() === '1'
                });
            }
        }
        if (newTxs.length > 0) {
            await bulkAddTransactions(newTxs);
            toast(`${newTxs.length} itens importados.`, 'success');
            onClose();
        } else {
            toast('Nenhum item válido encontrado.', 'error');
        }
    };

    return (
        <div className="p-6 space-y-6">
            <div className="grid grid-cols-2 gap-4">
                <button onClick={handleExport} className="p-4 border rounded hover:bg-slate-50 dark:hover:bg-slate-700 flex flex-col items-center dark:border-slate-600 dark:text-slate-200">
                    <Download size={24} className="mb-2 text-blue-500"/>
                    <span className="font-bold">Baixar CSV</span>
                    <span className="text-xs text-slate-500">Exportar todos os lançamentos</span>
                </button>
                <div className="p-4 border rounded dark:border-slate-600 dark:text-slate-200">
                    <div className="flex items-center gap-2 mb-2">
                        <Upload size={20} className="text-green-500"/>
                        <span className="font-bold">Importar</span>
                    </div>
                    <textarea value={csvContent} onChange={e=>setCsvContent(e.target.value)} placeholder="Cole o CSV aqui..." className="w-full h-20 text-xs p-1 border rounded dark:bg-slate-900 dark:border-slate-700"></textarea>
                    <button onClick={handleImport} className="w-full mt-2 bg-green-600 text-white text-xs py-1 rounded">Processar</button>
                </div>
            </div>
        </div>
    );
};

// --- MAIN PAGE COMPONENT ---

export const JournalEntries: React.FC = () => {
  const { transactions, accounts, costCenters, deleteTransaction } = useAccounting();
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 50;
  const toast = useToast();

  // Modal States
  const [isNewEntryOpen, setIsNewEntryOpen] = useState(false);
  const [isRecurringOpen, setIsRecurringOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | undefined>(undefined);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  // Helper for edit from list
  const handleEditRequest = (t: Transaction) => {
      setEditingTransaction(t);
      setIsNewEntryOpen(true);
  };

  const confirmDelete = async () => {
      if(deleteId) {
          try { await deleteTransaction(deleteId); toast('Excluído.', 'success'); } 
          catch(e:any) { toast(e.message, 'error'); }
          setDeleteId(null);
      }
  };

  // Filtering & Pagination
  const filtered = transactions.filter(t => 
      t.description.toLowerCase().includes(searchTerm.toLowerCase()) || 
      t.amount.toString().includes(searchTerm)
  );
  const totalPages = Math.ceil(filtered.length / itemsPerPage);
  const paginatedTransactions = filtered.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  // Close handlers
  const closeNewEntry = () => { setIsNewEntryOpen(false); setEditingTransaction(undefined); };

  // Determine if the item being deleted is part of a batch
  const transactionToDelete = deleteId ? transactions.find(t => t.id === deleteId) : null;
  const isBatchDeletion = !!transactionToDelete?.batchId;

  return (
    <div className="max-w-7xl mx-auto h-full flex flex-col animate-in fade-in duration-500">
      
      {/* 1. Header & Actions */}
      <div className="flex flex-col md:flex-row justify-between items-center mb-6 gap-4">
          <div>
              <h1 className="text-2xl font-bold text-slate-800 dark:text-white flex items-center gap-2">
                  <List className="text-app-blue"/> Diário de Lançamentos
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">Consulta e gestão de movimentações contábeis.</p>
          </div>
          
          <div className="flex gap-2">
              <button onClick={() => setIsRecurringOpen(true)} className="flex items-center px-4 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 shadow-sm transition-all">
                  <CalendarClock size={18} className="mr-2 text-purple-500"/>
                  Recorrências
              </button>
              <button onClick={() => setIsImportOpen(true)} className="flex items-center px-4 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 shadow-sm transition-all">
                  <FileText size={18} className="mr-2 text-orange-500"/>
                  Importar/Exp.
              </button>
              <button onClick={() => { setEditingTransaction(undefined); setIsNewEntryOpen(true); }} className="flex items-center px-4 py-2 bg-app-blue text-white rounded-lg hover:bg-blue-700 shadow-lg shadow-blue-500/30 transition-all hover:scale-105 active:scale-95">
                  <Plus size={20} className="mr-2"/>
                  Novo Lançamento
              </button>
          </div>
      </div>

      {/* 2. List (Consultation) */}
      <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700 flex flex-col flex-1 overflow-hidden">
          {/* Search Bar */}
          <div className="p-4 border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex justify-between items-center">
             <div className="relative w-full max-w-md">
                <input type="text" placeholder="Buscar por descrição ou valor..." value={searchTerm} onChange={e=>{setSearchTerm(e.target.value); setCurrentPage(1);}} className="w-full pl-10 pr-4 py-2 border border-slate-300 dark:border-slate-600 rounded-lg dark:bg-slate-900 dark:text-white focus:ring-2 focus:ring-app-blue outline-none"/>
                <Search size={18} className="absolute left-3 top-2.5 text-slate-400"/>
             </div>
             <div className="text-xs text-slate-500">Exibindo {paginatedTransactions.length} de {filtered.length}</div>
          </div>

          {/* Table */}
          <div className="flex-1 overflow-auto custom-scrollbar">
            <table className="w-full text-left text-sm border-collapse">
              <thead className="bg-white dark:bg-slate-800 sticky top-0 z-10 shadow-sm">
                <tr>
                  <th className="py-3 px-4 font-semibold text-slate-600 dark:text-slate-400 border-b dark:border-slate-700 w-28">Data</th>
                  <th className="py-3 px-4 font-semibold text-slate-600 dark:text-slate-400 border-b dark:border-slate-700">Histórico / Contas</th>
                  <th className="py-3 px-4 font-semibold text-slate-600 dark:text-slate-400 border-b dark:border-slate-700 text-right">Valor</th>
                  <th className="py-3 px-4 font-semibold text-slate-600 dark:text-slate-400 border-b dark:border-slate-700 text-center w-24">Ações</th>
                </tr>
              </thead>
              <tbody>
                {paginatedTransactions.map(t => {
                  const dbAcc = accounts.find(a=>a.id===t.debitAccountId);
                  const crAcc = accounts.find(a=>a.id===t.creditAccountId);
                  
                  return (
                  <tr key={t.id} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors">
                    <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap align-top">{new Date(t.date).toLocaleDateString('pt-BR')}</td>
                    <td className="py-3 px-4 align-top">
                      <div className="font-medium text-slate-800 dark:text-slate-200 flex items-center">
                        {t.description}
                        {t.batchId && <span className="ml-2 px-1.5 py-0.5 rounded bg-purple-100 text-purple-700 text-[10px] font-bold">Lote</span>}
                        {t.isRecurring && <span className="ml-2 px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 text-[10px] font-bold">Recorrente</span>}
                      </div>
                      <div className="text-xs text-slate-500 mt-1 grid grid-cols-1 sm:grid-cols-2 gap-1">
                        <div className="flex items-center gap-1 text-app-blue dark:text-blue-400">
                            <span className="font-bold">D:</span>
                            <span className="font-mono bg-blue-50 dark:bg-blue-900/30 px-1 rounded">[{dbAcc?.accountNumber}]</span>
                            <span className="truncate max-w-[150px]">{dbAcc?.name}</span>
                        </div>
                        <div className="flex items-center gap-1 text-app-red dark:text-red-400">
                            <span className="font-bold">C:</span>
                            <span className="font-mono bg-red-50 dark:bg-red-900/30 px-1 rounded">[{crAcc?.accountNumber}]</span>
                            <span className="truncate max-w-[150px]">{crAcc?.name}</span>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-800 dark:text-slate-200 font-bold text-right align-top">{formatCurrency(t.amount)}</td>
                    <td className="py-3 px-4 text-center align-top">
                      <div className="flex justify-center gap-2">
                        <button onClick={() => handleEditRequest(t)} className="p-1.5 text-slate-400 hover:text-app-blue hover:bg-blue-50 rounded transition-colors"><Edit2 size={16}/></button>
                        <button onClick={() => setDeleteId(t.id)} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"><Trash2 size={16}/></button>
                      </div>
                    </td>
                  </tr>
                )})}
                {paginatedTransactions.length === 0 && (
                    <tr><td colSpan={4} className="py-12 text-center text-slate-400">Nenhum lançamento encontrado.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="p-3 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex justify-end gap-2">
                 <button disabled={currentPage === 1} onClick={() => setCurrentPage(p => p - 1)} className="p-2 rounded bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600 disabled:opacity-50"><ChevronLeft size={16}/></button>
                 <span className="px-3 py-2 text-sm text-slate-600 dark:text-slate-300">Pág {currentPage}</span>
                 <button disabled={currentPage === totalPages} onClick={() => setCurrentPage(p => p + 1)} className="p-2 rounded bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600 disabled:opacity-50"><ChevronRight size={16}/></button>
            </div>
          )}
      </div>

      {/* --- MODALS --- */}

      {/* New/Edit Modal */}
      <Modal isOpen={isNewEntryOpen} onClose={closeNewEntry} title={editingTransaction ? 'Editar Lançamento' : 'Novo Lançamento'}>
          <NewEntryForm 
            initialData={editingTransaction} 
            onCancel={closeNewEntry} 
            onSuccess={() => { closeNewEntry(); toast(editingTransaction ? 'Atualizado' : 'Criado', 'success'); }}
          />
      </Modal>

      {/* Recurring Manager Modal */}
      <Modal isOpen={isRecurringOpen} onClose={() => setIsRecurringOpen(false)} title="Gerenciamento de Recorrências" size="xl">
          <RecurringManager 
            onClose={() => setIsRecurringOpen(false)} 
            onEdit={(t) => { setIsRecurringOpen(false); handleEditRequest(t); }} 
          />
      </Modal>

      {/* Import/Export Modal */}
      <Modal isOpen={isImportOpen} onClose={() => setIsImportOpen(false)} title="Importar e Exportar Dados" size="md">
          <ImportExportModal onClose={() => setIsImportOpen(false)} />
      </Modal>

      {/* Delete Confirmation Alert */}
      {deleteId && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
            <div className="bg-white dark:bg-slate-800 p-6 rounded-lg shadow-xl max-w-sm w-full border border-slate-200 dark:border-slate-700">
                <div className="flex items-center gap-3 mb-4">
                    <div className="p-2 bg-red-100 dark:bg-red-900/30 rounded-full text-red-600">
                        <AlertTriangle size={24}/>
                    </div>
                    <h3 className="font-bold text-lg dark:text-white">Confirmar Exclusão</h3>
                </div>
                
                <p className="text-slate-600 dark:text-slate-300 text-sm mb-4">
                    {isBatchDeletion 
                        ? "ATENÇÃO: Este item faz parte de um lote (lançamento múltiplo). A exclusão removerá TODAS as linhas vinculadas a este lote para manter a integridade contábil."
                        : "Tem certeza que deseja excluir este lançamento permanentemente?"
                    }
                </p>
                
                <div className="flex justify-end gap-2">
                    <button onClick={() => setDeleteId(null)} className="px-4 py-2 rounded text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700">Cancelar</button>
                    <button onClick={confirmDelete} className="px-4 py-2 rounded bg-red-600 text-white hover:bg-red-700 shadow font-medium">Excluir</button>
                </div>
            </div>
        </div>
      )}

    </div>
  );
};