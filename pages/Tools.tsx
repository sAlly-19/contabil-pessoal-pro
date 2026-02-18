import React, { useState } from 'react';
import { useAccounting } from '../context/AccountingContext';
import { AccountType } from '../types';
import { useToast } from '../context/ToastContext';
import { generateId, formatCurrency } from '../utils';
import { Save, Upload, Download, Archive, Database, Tags, FileText, Trash2, Plus, AlertTriangle, CheckCircle, FileSpreadsheet, X } from 'lucide-react';

// --- Reusable Confirmation Modal ---
interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  isDanger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

const ConfirmModal: React.FC<ConfirmModalProps> = ({ isOpen, title, message, confirmLabel = "Confirmar", isDanger = false, onConfirm, onCancel }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-800 rounded-lg shadow-2xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-700 transform transition-all scale-100">
        <div className="flex items-center gap-4 mb-5">
          <div className={`p-3 rounded-full ${isDanger ? 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400' : 'bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400'}`}>
            <AlertTriangle size={28} />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-800 dark:text-white">{title}</h3>
          </div>
        </div>
        
        <p className="text-sm text-slate-600 dark:text-slate-300 mb-6 leading-relaxed">
          {message}
        </p>

        <div className="flex justify-end gap-3">
          <button 
            onClick={onCancel}
            className="px-4 py-2 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg font-medium transition-colors"
          >
            Cancelar
          </button>
          <button 
            onClick={onConfirm}
            className={`px-4 py-2 text-white rounded-lg font-medium shadow-md transition-colors flex items-center ${isDanger ? 'bg-red-600 hover:bg-red-700' : 'bg-app-blue hover:bg-blue-700'}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

// --- Sub-component for Cost Centers ---
const CostCenterManager: React.FC = () => {
  const { costCenters, addCostCenter, deleteCostCenter } = useAccounting();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const toast = useToast();
  
  // Modal State
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const handleAdd = async () => {
    if (!name || !code) {
        toast('Por favor, preencha o Código e o Nome.', 'info');
        return;
    }

    try {
      await addCostCenter({ name, code });
      setName(''); setCode('');
      toast('Centro de custo adicionado com sucesso!', 'success');
    } catch (e: any) {
      console.error(e);
      toast(`Erro ao adicionar: ${e.message}`, 'error');
    }
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    try {
        await deleteCostCenter(deleteId);
        toast('Centro de custo removido com sucesso!', 'success');
    } catch (e: any) {
        console.error(e);
        toast(`Erro ao remover: ${e.message}`, 'error');
    } finally {
        setDeleteId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <input 
          placeholder="Cód (ex: CC01)" 
          className="w-24 px-3 py-2 border rounded text-sm dark:bg-slate-700 dark:border-slate-600 dark:text-white focus:ring-2 focus:ring-app-blue outline-none"
          value={code} onChange={e => setCode(e.target.value)}
        />
        <input 
          placeholder="Nome do Centro de Custo" 
          className="flex-1 px-3 py-2 border rounded text-sm dark:bg-slate-700 dark:border-slate-600 dark:text-white focus:ring-2 focus:ring-app-blue outline-none"
          value={name} onChange={e => setName(e.target.value)}
        />
        <button onClick={handleAdd} className="bg-app-blue text-white px-3 py-2 rounded hover:bg-blue-600 transition-colors"><Plus size={16}/></button>
      </div>
      <ul className="space-y-2 max-h-40 overflow-auto custom-scrollbar">
        {costCenters.map(cc => (
          <li key={cc.id} className="flex justify-between items-center p-2 bg-slate-50 dark:bg-slate-700/50 rounded text-sm hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors">
             <span className="dark:text-slate-200"><strong>{cc.code}</strong> - {cc.name}</span>
             <button onClick={() => setDeleteId(cc.id)} className="text-slate-400 hover:text-red-500"><Trash2 size={14}/></button>
          </li>
        ))}
      </ul>
      
      <ConfirmModal 
        isOpen={!!deleteId}
        title="Excluir Centro de Custo"
        message="Tem certeza que deseja remover este centro de custo?"
        isDanger={true}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  );
};

export const Tools: React.FC = () => {
  const { exportBackup, restoreBackup, exportBackupCSV, restoreBackupCSV, accounts, addTransaction, deleteTransaction, transactions } = useAccounting();
  const toast = useToast();
  const [backupFile, setBackupFile] = useState<File | null>(null);
  const [backupFileCSV, setBackupFileCSV] = useState<File | null>(null);
  const [closingMonth, setClosingMonth] = useState(new Date().getMonth());
  const [closingYear, setClosingYear] = useState(new Date().getFullYear());
  const [isProcessing, setIsProcessing] = useState(false);

  // Modal State Management
  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    action: () => void;
    isDanger?: boolean;
  }>({ isOpen: false, title: '', message: '', action: () => {} });

  const closeConfirm = () => setConfirmState(prev => ({ ...prev, isOpen: false }));

  // --- JSON Backup Handlers ---
  const handleDownloadBackup = async () => {
    try {
      const json = await exportBackup();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `backup_contabil_${new Date().toISOString().split('T')[0]}.json`;
      a.click();
      toast('Backup JSON gerado e download iniciado!', 'success');
    } catch (e: any) {
      console.error(e);
      toast(`Erro ao gerar backup JSON: ${e.message}`, 'error');
    }
  };

  const handleRestoreBackup = () => {
    if (!backupFile) return toast("Selecione um arquivo .json primeiro.", 'info');
    
    setConfirmState({
        isOpen: true,
        title: "Restaurar Backup JSON",
        message: "ATENÇÃO: Esta ação APAGARÁ todos os dados atuais do sistema e restaurará os dados do arquivo selecionado. Esta operação é irreversível. Deseja continuar?",
        isDanger: true,
        action: processRestoreJSON
    });
  };

  const processRestoreJSON = () => {
    if (!backupFile) return;
    closeConfirm();
    setIsProcessing(true);
    const reader = new FileReader();
    
    reader.onload = async (e) => {
      try {
        const content = e.target?.result as string;
        const parsed = JSON.parse(content);
        if(!parsed.accounts || !Array.isArray(parsed.accounts)) {
             throw new Error("Estrutura do JSON inválida (faltam contas).");
        }

        await restoreBackup(content);
        toast("Backup JSON restaurado com sucesso! Recarregando sistema...", 'success');
        setTimeout(() => window.location.reload(), 1500);
      } catch (err: any) {
        console.error(err);
        toast(`Erro ao restaurar JSON: ${err.message}`, 'error');
        setIsProcessing(false);
      }
    };
    
    reader.onerror = () => {
        toast("Erro crítico ao ler o arquivo selecionado.", 'error');
        setIsProcessing(false);
    };

    reader.readAsText(backupFile);
  };

  // --- CSV Backup Handlers ---
  const handleDownloadBackupCSV = async () => {
    try {
      const csvData = await exportBackupCSV();
      const blob = new Blob([csvData], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `backup_completo_${new Date().toISOString().split('T')[0]}.csv`;
      a.click();
      toast('Backup CSV gerado e download iniciado!', 'success');
    } catch (e: any) {
      console.error(e);
      toast(`Erro ao gerar backup CSV: ${e.message}`, 'error');
    }
  };

  const handleRestoreBackupCSV = () => {
    if (!backupFileCSV) return toast("Selecione um arquivo .csv primeiro.", 'info');

    setConfirmState({
        isOpen: true,
        title: "Restaurar Backup CSV",
        message: "ATENÇÃO: Esta ação APAGARÁ todos os dados atuais e tentará reconstruir o banco de dados a partir do CSV. Certifique-se que o arquivo foi gerado por este sistema. Deseja continuar?",
        isDanger: true,
        action: processRestoreCSV
    });
  };

  const processRestoreCSV = () => {
    if (!backupFileCSV) return;
    closeConfirm();
    setIsProcessing(true);
    const reader = new FileReader();
    
    reader.onload = async (e) => {
      try {
        const content = e.target?.result as string;
        await restoreBackupCSV(content);
        toast("Backup CSV restaurado com sucesso! Recarregando sistema...", 'success');
        setTimeout(() => window.location.reload(), 1500);
      } catch (err: any) {
        console.error(err);
        toast(`Erro ao restaurar CSV: ${err.message}`, 'error');
        setIsProcessing(false);
      }
    };
    
    reader.onerror = () => {
        toast("Erro crítico ao ler o arquivo CSV.", 'error');
        setIsProcessing(false);
    };

    reader.readAsText(backupFileCSV);
  };

  // --- ARE Handler ---
  const handleClosePeriod = () => {
      setConfirmState({
          isOpen: true,
          title: "Encerrar Período (ARE)",
          message: `Confirma o encerramento do período ${closingMonth+1}/${closingYear}? \n\nIsso recalculará os saldos. Se já houver um encerramento para este mês, ele será substituído.`,
          isDanger: false,
          action: processClosePeriod
      });
  };

  const processClosePeriod = async () => {
    closeConfirm();
    setIsProcessing(true);
    try {
        // Construct YYYY-MM-DD strings to ensure local comparison works
        const mStr = (closingMonth + 1).toString().padStart(2, '0');
        const startStr = `${closingYear}-${mStr}-01`;
        const lastDay = new Date(closingYear, closingMonth + 1, 0).getDate();
        const endStr = `${closingYear}-${mStr}-${lastDay}`;
        
        // 1. Find Equity Account (ARE)
        let equityAccount = accounts.find(a => 
            a.type === AccountType.EQUITY && 
            a.isAnalytical && 
            /superávit|déficit|resultado|lucro|prejuízo|acumulado/i.test(a.name)
        );
        
        if (!equityAccount) {
            equityAccount = accounts.find(a => a.type === AccountType.EQUITY && a.isAnalytical);
        }
        
        if (!equityAccount) {
          throw new Error("Conta de Patrimônio Líquido (ARE) não encontrada. Crie uma conta 'Resultado do Período' no grupo PL.");
        }

        let entriesCount = 0;
        const batchId = generateId();
        
        // 2. Iterate ALL analytical accounts of type Revenue or Expense
        const resultAccounts = accounts.filter(a => a.isAnalytical && (a.type === AccountType.REVENUE || a.type === AccountType.EXPENSE));

        for (const acc of resultAccounts) {
           const closingDesc = `ARE: Encerramento ${acc.code} - ${acc.name}`;
           
           // Check if a closing entry already exists for this exact account and date
           const existingTx = transactions.find(t => t.date === endStr && t.description === closingDesc);

           // Calculate Balance for this specific period
           let periodDebits = 0;
           let periodCredits = 0;

           transactions.forEach(t => {
                // IMPORTANT: Ignore the old closing transaction when calculating the new balance
                if (existingTx && t.id === existingTx.id) return;

                if (t.date >= startStr && t.date <= endStr) {
                    if (t.debitAccountId === acc.id) periodDebits += t.amount;
                    if (t.creditAccountId === acc.id) periodCredits += t.amount;
                }
           });

           // Net Balance
           const netBalance = periodDebits - periodCredits;
           
           // If balance is zero AND there was an existing transaction, delete the old one and do nothing else.
           // If balance is zero and no transaction, do nothing.
           if (Math.abs(netBalance) < 0.01) {
              if (existingTx) {
                  await deleteTransaction(existingTx.id);
              }
              continue; 
           }

           // If there is a balance, update or create
           // If existing transaction exists, we delete it first to be safe and clean, then create new.
           if (existingTx) {
               await deleteTransaction(existingTx.id);
           }

           if (netBalance > 0) {
              // DEBIT balance (Expense) -> CREDIT it to zero
              await addTransaction({
                 date: endStr,
                 description: closingDesc,
                 amount: Math.abs(netBalance),
                 debitAccountId: equityAccount.id, 
                 creditAccountId: acc.id,
                 isRecurring: false,
                 batchId: batchId
              });
           } else {
              // CREDIT balance (Revenue) -> DEBIT it to zero
              await addTransaction({
                 date: endStr,
                 description: closingDesc,
                 amount: Math.abs(netBalance),
                 debitAccountId: acc.id, 
                 creditAccountId: equityAccount.id,
                 isRecurring: false,
                 batchId: batchId
              });
           }
           entriesCount++;
        }
        
        toast(`Processo concluído! ${entriesCount} lançamentos de encerramento foram gerados/atualizados.`, 'success');

    } catch (e: any) {
        console.error(e);
        toast(`Erro no encerramento: ${e.message}`, 'error');
    } finally {
        setIsProcessing(false);
    }
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-10 animate-slide-up">
      
      {/* ARE */}
      <div className="bg-white dark:bg-slate-800 p-6 rounded-xl shadow-lg border border-slate-200 dark:border-slate-700 hover:shadow-xl transition-all duration-300">
         <div className="flex items-center gap-3 mb-4">
            <div className="p-3 bg-blue-100 dark:bg-blue-900/30 rounded-lg text-app-blue dark:text-blue-400">
                <Archive size={24} />
            </div>
            <div>
                <h2 className="text-lg font-bold text-slate-800 dark:text-white">Encerramento (ARE)</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">Apuração de Resultado do Exercício</p>
            </div>
         </div>
         <p className="text-sm text-slate-600 dark:text-slate-300 mb-6 leading-relaxed">
            Esta rotina zera os saldos das contas de <strong>Receita</strong> e <strong>Despesa</strong> do período selecionado, transferindo o lucro ou prejuízo para o Patrimônio Líquido.
         </p>
         
         <div className="bg-slate-50 dark:bg-slate-700/30 p-4 rounded-lg border border-slate-100 dark:border-slate-600 mb-4">
            <label className="text-xs font-semibold text-slate-500 uppercase mb-2 block">Período de Apuração</label>
            <div className="flex gap-2 items-center">
                <select 
                    className="flex-1 p-2.5 border border-slate-300 dark:border-slate-600 rounded-lg dark:bg-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-app-blue" 
                    value={closingMonth} 
                    onChange={e=>setClosingMonth(parseInt(e.target.value))}
                >
                {Array.from({length:12},(_,i)=>i).map(m => <option key={m} value={m}>{new Date(0,m).toLocaleDateString('pt-BR',{month:'long'})}</option>)}
                </select>
                <input 
                    type="number" 
                    className="w-24 p-2.5 border border-slate-300 dark:border-slate-600 rounded-lg dark:bg-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-app-blue" 
                    value={closingYear} 
                    onChange={e=>setClosingYear(parseInt(e.target.value))}
                />
            </div>
         </div>

         <button 
            onClick={handleClosePeriod} 
            disabled={isProcessing}
            className="w-full py-3 bg-app-blue hover:bg-blue-600 text-white font-medium rounded-lg shadow-md hover:shadow-lg transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed flex justify-center items-center"
         >
            {isProcessing ? 'Processando...' : 'Encerrar Período'}
         </button>
      </div>

      {/* Backup */}
      <div className="bg-white dark:bg-slate-800 p-6 rounded-xl shadow-lg border border-slate-200 dark:border-slate-700 hover:shadow-xl transition-all duration-300">
         <div className="flex items-center gap-3 mb-4">
            <div className="p-3 bg-purple-100 dark:bg-purple-900/30 rounded-lg text-purple-600 dark:text-purple-400">
                <Database size={24} />
            </div>
            <div>
                <h2 className="text-lg font-bold text-slate-800 dark:text-white">Backup & Restore</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">Segurança dos dados</p>
            </div>
         </div>
         
         {/* JSON SECTION */}
         <div className="space-y-4 mb-6">
            <h3 className="text-xs font-bold text-slate-500 uppercase">Formato JSON (Padrão)</h3>
            <div>
                <button 
                    onClick={handleDownloadBackup} 
                    className="flex items-center justify-between w-full p-3 border border-slate-200 dark:border-slate-600 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors group"
                >
                    <div className="text-left">
                        <span className="block text-sm font-semibold text-slate-700 dark:text-slate-200">Exportar JSON</span>
                        <span className="text-xs text-slate-500">Arquivo completo e estruturado</span>
                    </div>
                    <Download size={18} className="text-slate-400 group-hover:text-app-blue" />
                </button>
            </div>

            <div className="flex gap-2">
                  <div className="relative flex-1">
                      <input 
                        type="file" 
                        accept=".json"
                        onChange={e => setBackupFile(e.target.files?.[0] || null)} 
                        className="block w-full text-xs text-slate-500
                        file:mr-2 file:py-1.5 file:px-3
                        file:rounded file:border-0
                        file:text-xs file:font-semibold
                        file:bg-slate-100 file:text-slate-700
                        hover:file:bg-slate-200
                        dark:file:bg-slate-700 dark:file:text-slate-200
                        cursor-pointer border border-slate-200 dark:border-slate-600 rounded-lg p-1"
                      />
                  </div>
                  <button 
                    onClick={handleRestoreBackup} 
                    disabled={!backupFile || isProcessing}
                    className="px-4 py-1.5 bg-red-500 hover:bg-red-600 text-white text-xs font-medium rounded-lg shadow disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    Restaurar
                  </button>
            </div>
         </div>

         <hr className="border-slate-100 dark:border-slate-700 my-4"/>

         {/* CSV SECTION */}
         <div className="space-y-4">
            <h3 className="text-xs font-bold text-slate-500 uppercase flex items-center gap-2">
                <FileSpreadsheet size={14}/> Formato CSV (Excel)
            </h3>
            <div>
                <button 
                    onClick={handleDownloadBackupCSV} 
                    className="flex items-center justify-between w-full p-3 border border-slate-200 dark:border-slate-600 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors group"
                >
                    <div className="text-left">
                        <span className="block text-sm font-semibold text-slate-700 dark:text-slate-200">Exportar CSV Completo</span>
                        <span className="text-xs text-slate-500">Separado por tabelas (Multisection)</span>
                    </div>
                    <Download size={18} className="text-slate-400 group-hover:text-app-blue" />
                </button>
            </div>

            <div className="flex gap-2">
                  <div className="relative flex-1">
                      <input 
                        type="file" 
                        accept=".csv"
                        onChange={e => setBackupFileCSV(e.target.files?.[0] || null)} 
                        className="block w-full text-xs text-slate-500
                        file:mr-2 file:py-1.5 file:px-3
                        file:rounded file:border-0
                        file:text-xs file:font-semibold
                        file:bg-slate-100 file:text-slate-700
                        hover:file:bg-slate-200
                        dark:file:bg-slate-700 dark:file:text-slate-200
                        cursor-pointer border border-slate-200 dark:border-slate-600 rounded-lg p-1"
                      />
                  </div>
                  <button 
                    onClick={handleRestoreBackupCSV} 
                    disabled={!backupFileCSV || isProcessing}
                    className="px-4 py-1.5 bg-red-500 hover:bg-red-600 text-white text-xs font-medium rounded-lg shadow disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    Restaurar
                  </button>
            </div>
         </div>

         {(backupFile || backupFileCSV) && (
            <div className="mt-4 p-2 bg-orange-50 dark:bg-orange-900/20 rounded border border-orange-100 dark:border-orange-900/50 text-xs text-orange-600 dark:text-orange-400 flex items-center">
                <AlertTriangle size={12} className="mr-2"/> Cuidado: A restauração apagará todos os dados atuais.
            </div>
         )}
      </div>

      {/* Cost Centers */}
      <div className="bg-white dark:bg-slate-800 p-6 rounded-xl shadow-lg border border-slate-200 dark:border-slate-700 hover:shadow-xl transition-all duration-300 md:col-span-2">
         <div className="flex items-center gap-3 mb-4">
            <div className="p-3 bg-green-100 dark:bg-green-900/30 rounded-lg text-green-600 dark:text-green-400">
                <Tags size={24} />
            </div>
            <div>
                <h2 className="text-lg font-bold text-slate-800 dark:text-white">Centros de Custo</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">Segmentação de lançamentos</p>
            </div>
         </div>
         <CostCenterManager />
      </div>

      <ConfirmModal 
        isOpen={confirmState.isOpen}
        title={confirmState.title}
        message={confirmState.message}
        isDanger={confirmState.isDanger}
        onConfirm={confirmState.action}
        onCancel={closeConfirm}
      />
    </div>
  );
};