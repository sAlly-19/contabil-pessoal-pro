import React, { useState, useEffect } from 'react';
import { useAccounting } from '../context/AccountingContext';
import { useToast } from '../context/ToastContext';
import { Account, AccountType } from '../types';
import { sortAccounts, getParentCode } from '../utils';
import { Plus, Trash2, Folder, File, Edit2, X, Download, Upload, AlertTriangle, CheckCircle, Info, RefreshCw, Hash } from 'lucide-react';

const AccountRow: React.FC<{ 
  account: Account; 
  level: number; 
  onDelete: (account: Account) => void;
  onEdit: (account: Account) => void;
}> = ({ account, level, onDelete, onEdit }) => {
  const paddingLeft = level * 20 + 12;

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    onDelete(account);
  };

  const handleEdit = (e: React.MouseEvent) => {
    e.stopPropagation();
    onEdit(account);
  };

  return (
    <tr className="hover:bg-slate-50 dark:hover:bg-slate-800 border-b border-slate-100 dark:border-slate-800 group">
      <td className="py-2 px-4 text-xs font-mono text-slate-500 dark:text-slate-400 w-20">
          {account.accountNumber}
      </td>
      <td className="py-2 pr-4 text-sm font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap" style={{ paddingLeft: `${paddingLeft}px` }}>
        <div className="flex items-center">
          {account.isAnalytical ? (
            <File size={14} className="mr-2 text-slate-400" />
          ) : (
            <Folder size={14} className="mr-2 text-app-blue dark:text-blue-400" />
          )}
          {account.code}
        </div>
      </td>
      <td className="py-2 px-4 text-sm font-medium text-slate-800 dark:text-slate-200">
        {account.name}
      </td>
      <td className="py-2 px-4 text-xs text-slate-500 dark:text-slate-400">
        {account.type}
      </td>
      <td className="py-2 px-4 text-xs text-slate-500 dark:text-slate-400">
        {account.nature}
      </td>
      <td className="py-2 px-4 text-right flex justify-end space-x-2">
        <button 
          onClick={handleEdit}
          className="text-slate-400 hover:text-app-blue dark:hover:text-blue-400 opacity-0 group-hover:opacity-100 transition-opacity"
          title="Editar Conta"
        >
          <Edit2 size={16} />
        </button>
        <button 
          onClick={handleDelete}
          className="text-slate-400 hover:text-red-600 dark:hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity"
          title="Excluir Conta"
        >
          <Trash2 size={16} />
        </button>
      </td>
    </tr>
  );
};

export const ChartOfAccounts: React.FC = () => {
  const { accounts, addAccount, updateAccount, deleteAccount, bulkAddAccounts } = useAccounting();
  const toast = useToast();
  const [showModal, setShowModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [importContent, setImportContent] = useState('');
  
  // Delete Modal State
  const [accountToDelete, setAccountToDelete] = useState<Account | null>(null);

  // New Account Form State
  const [accountNumber, setAccountNumber] = useState(''); // Manual "Reduzida"
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>(AccountType.ASSET);
  const [isAnalytical, setIsAnalytical] = useState(true);
  
  // Autofill Helper State
  const [selectedParentId, setSelectedParentId] = useState<string>('');

  // Validation State
  const [parentInfo, setParentInfo] = useState<{account: Account | null, status: 'valid' | 'missing' | 'error_analytical' | 'root' | null}>({ account: null, status: null });

  // Accounts are automatically updated via useAccounting -> useLiveQuery
  const sortedAccounts = sortAccounts(accounts);
  
  // Filter potential parents (Synthetic accounts only)
  const syntheticAccounts = sortedAccounts.filter(a => !a.isAnalytical);

  // --- Suggest Next Code Logic ---
  const handleParentChange = (parentId: string) => {
      setSelectedParentId(parentId);
      
      const parent = accounts.find(a => a.id === parentId);
      if (!parent) return;

      // Update Type to match parent
      setType(parent.type);
      
      // Find all direct children of this parent
      const children = accounts.filter(a => a.parentId === parentId);
      
      let nextSuffix = 1;
      
      if (children.length > 0) {
          // Extract the last part of the code
          const suffixes = children.map(c => {
              const parts = c.code.split('.');
              return parseInt(parts[parts.length - 1]);
          }).filter(n => !isNaN(n));
          
          if (suffixes.length > 0) {
              nextSuffix = Math.max(...suffixes) + 1;
          }
      }
      
      let padSize = 2; // Default to 01
      const sibling = children[0];
      if (sibling) {
          const parts = sibling.code.split('.');
          const lastPart = parts[parts.length - 1];
          padSize = lastPart.length;
      } else {
          padSize = parent.level >= 2 ? 2 : 1;
      }
      
      const newSuffix = nextSuffix.toString().padStart(padSize, '0');
      setCode(`${parent.code}.${newSuffix}`);
  };

  // --- Real-time Validation Effect ---
  useEffect(() => {
     if (!code) {
         setParentInfo({ account: null, status: null });
         return;
     }

     const parentCode = getParentCode(code);
     
     if (!parentCode) {
         setParentInfo({ account: null, status: 'root' });
         return;
     }

     const parent = accounts.find(a => a.code === parentCode);

     if (!parent) {
         setParentInfo({ account: null, status: 'missing' });
     } else {
         if (parent.isAnalytical) {
             setParentInfo({ account: parent, status: 'error_analytical' });
         } else {
             setParentInfo({ account: parent, status: 'valid' });
             if (parent.id !== selectedParentId) {
                 setSelectedParentId(parent.id);
                 if (parent.type !== type) setType(parent.type);
             }
         }
     }
  }, [code, accounts]);

  const openModal = (account?: Account) => {
    if (account) {
      setEditingId(account.id);
      setAccountNumber(account.accountNumber || '');
      setCode(account.code);
      setName(account.name);
      setType(account.type);
      setIsAnalytical(account.isAnalytical);
      setSelectedParentId(account.parentId || '');
    } else {
      setEditingId(null);
      setAccountNumber('');
      setCode('');
      setName('');
      setType(AccountType.ASSET);
      setIsAnalytical(true);
      setSelectedParentId('');
    }
    setShowModal(true);
  };

  const checkCodeExists = (c: string) => {
     return accounts.some(a => a.code === c && a.id !== editingId);
  };

  const checkNumberExists = (n: string) => {
      return accounts.some(a => a.accountNumber === n && a.id !== editingId);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!accountNumber) {
        toast("ERRO: O número da conta (Reduzida) é obrigatório.", 'error');
        return;
    }

    if (checkNumberExists(accountNumber)) {
        toast(`ERRO: A conta reduzida '${accountNumber}' já existe.`, 'error');
        return;
    }

    if (checkCodeExists(code)) {
       toast("ERRO: Este código hierárquico já está em uso.", 'error');
       return;
    }

    // Double check parent logic on submit to be safe
    const parentCode = getParentCode(code);
    let parentId: string | null = null;
    
    if (parentCode) {
      const parent = accounts.find(a => a.code === parentCode);
      if (parent) {
        if (parent.isAnalytical && parent.id !== editingId) { 
            toast(`A conta pai (${parent.code}) é analítica. Converta-a para sintética antes de adicionar uma filha.`, 'error');
            return;
        }
        parentId = parent.id;
      } else {
        toast(`Conta pai com código '${parentCode}' não encontrada.`, 'error');
        return;
      }
    } else if (code.includes('.')) {
         toast(`Conta pai não encontrada para '${code}'.`, 'error');
         return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
          accountNumber,
          code,
          name,
          type,
          parentId,
          isAnalytical
      };

      if (editingId) {
        await updateAccount(editingId, payload);
        toast("Conta atualizada com sucesso!", "success");
      } else {
        await addAccount(payload);
        toast("Conta criada com sucesso!", "success");
      }

      setShowModal(false);
      setEditingId(null);
      setCode('');
      setName('');
      setAccountNumber('');
    } catch (error: any) {
      console.error(error);
      toast(`Erro: ${error.message || 'Erro desconhecido'}`, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // --- Deletion Logic ---

  const handleDeleteRequest = (account: Account) => {
    setAccountToDelete(account);
  };

  const confirmDelete = async () => {
    if (!accountToDelete) return;
    try {
      await deleteAccount(accountToDelete.id);
      toast("Conta excluída com sucesso.", "success");
      setAccountToDelete(null);
    } catch (error: any) {
      toast(`Erro ao excluir: ${error.message}`, "error");
    }
  };

  const cancelDelete = () => {
    setAccountToDelete(null);
  };

  // --- Import / Export ---

  const handleExport = () => {
    let csv = "conta;codigo;nome;tipo;analitica\n";
    sortedAccounts.forEach(acc => {
      csv += `${acc.accountNumber};${acc.code};${acc.name};${acc.type};${acc.isAnalytical ? '1' : '0'}\n`;
    });
    
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "plano_de_contas.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast("Download iniciado.", "info");
  };

  const handleImport = async () => {
    if (!importContent.trim()) return;
    
    const lines = importContent.trim().split('\n');
    const newAccounts: any[] = [];
    
    const dataLines = lines[0].toLowerCase().includes('codigo') ? lines.slice(1) : lines;
    
    dataLines.sort((a, b) => {
        const codeA = a.split(';')[1] || '';
        const codeB = b.split(';')[1] || '';
        return codeA.length - codeB.length || codeA.localeCompare(codeB);
    });

    for (const line of dataLines) {
        if(!line.trim()) continue;
        const parts = line.split(';');
        if (parts.length < 4) continue;

        // format: conta;codigo;nome;tipo;analitica
        const [num, c, n, t, a] = parts;
        const cleanCode = c.trim();
        
        const parentCode = getParentCode(cleanCode);
        let parentId = null;

        if (parentCode) {
            const existingParent = accounts.find(ac => ac.code === parentCode);
            if (existingParent) {
                parentId = existingParent.id;
            }
        }
        
        let accType = AccountType.ASSET;
        Object.values(AccountType).forEach(val => {
            if (val.toLowerCase() === t.trim().toLowerCase()) accType = val;
        });

        newAccounts.push({
            accountNumber: num.trim(),
            code: cleanCode,
            name: n.trim(),
            type: accType,
            parentId: parentId, 
            isAnalytical: a?.trim() === '1' || a?.trim().toLowerCase() === 'true'
        });
    }

    try {
        await bulkAddAccounts(newAccounts);
        setShowImportModal(false);
        setImportContent('');
        toast("Importação concluída!", "success");
    } catch (e: any) {
        toast("Erro na importação: " + e.message, "error");
    }
  };

  const hasCriticalError = parentInfo.status === 'missing' || parentInfo.status === 'error_analytical' || checkCodeExists(code) || checkNumberExists(accountNumber);

  return (
    <div className="flex flex-col h-full bg-white dark:bg-slate-800 shadow-sm border border-slate-200 dark:border-slate-700 rounded-lg transition-colors">
      <div className="p-4 border-b border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row justify-between items-center bg-slate-50 dark:bg-slate-800/50 rounded-t-lg gap-4">
        <div>
           <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200 uppercase tracking-wide">Estrutura do Plano de Contas</h2>
           <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Gerencie a hierarquia das suas contas.</p>
        </div>
        <div className="flex gap-2">
            <button onClick={handleExport} className="flex items-center px-3 py-2 bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 text-xs font-medium rounded hover:bg-slate-50 dark:hover:bg-slate-600">
              <Download size={14} className="mr-2" /> Exportar
            </button>
            <button onClick={() => setShowImportModal(true)} className="flex items-center px-3 py-2 bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 text-xs font-medium rounded hover:bg-slate-50 dark:hover:bg-slate-600">
              <Upload size={14} className="mr-2" /> Importar
            </button>
            <button onClick={() => openModal()} className="flex items-center px-4 py-2 bg-app-blue text-white text-sm font-medium rounded hover:bg-blue-700 transition-colors shadow-sm">
              <Plus size={16} className="mr-2" /> Nova Conta
            </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto custom-scrollbar">
        <table className="w-full text-left border-collapse">
          <thead className="bg-white dark:bg-slate-800 sticky top-0 z-10 shadow-sm">
            <tr>
              <th className="py-3 px-4 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase border-b border-slate-200 dark:border-slate-700 w-20">Conta</th>
              <th className="py-3 px-4 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase border-b border-slate-200 dark:border-slate-700 w-64">Código</th>
              <th className="py-3 px-4 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase border-b border-slate-200 dark:border-slate-700">Descrição</th>
              <th className="py-3 px-4 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase border-b border-slate-200 dark:border-slate-700 w-32">Grupo</th>
              <th className="py-3 px-4 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase border-b border-slate-200 dark:border-slate-700 w-24">Natureza</th>
              <th className="py-3 px-4 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase border-b border-slate-200 dark:border-slate-700 w-24"></th>
            </tr>
          </thead>
          <tbody>
            {sortedAccounts.map(account => (
              <AccountRow key={account.id} account={account} level={account.level} onDelete={handleDeleteRequest} onEdit={openModal}/>
            ))}
          </tbody>
        </table>
      </div>

      {/* Delete Confirmation Modal */}
      {accountToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="bg-white dark:bg-slate-800 rounded-lg shadow-2xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-700 transform transition-all scale-100">
                <div className="flex items-center gap-4 mb-5">
                    <div className="p-3 bg-red-100 dark:bg-red-900/30 rounded-full text-red-600 dark:text-red-400"><AlertTriangle size={28} /></div>
                    <div><h3 className="text-lg font-bold text-slate-800 dark:text-white">Excluir Conta</h3></div>
                </div>
                <div className="bg-slate-50 dark:bg-slate-900/50 p-4 rounded-lg border border-slate-100 dark:border-slate-700 mb-6">
                     <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Conta: {accountToDelete.accountNumber}</div>
                     <div className="text-lg font-mono font-bold text-slate-700 dark:text-slate-300">{accountToDelete.code}</div>
                     <div className="font-medium text-slate-800 dark:text-white text-base">{accountToDelete.name}</div>
                </div>
                <div className="flex justify-end gap-3">
                    <button onClick={cancelDelete} className="px-4 py-2 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg font-medium">Cancelar</button>
                    <button onClick={confirmDelete} className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium shadow-md flex items-center"><Trash2 size={18} className="mr-2"/> Confirmar</button>
                </div>
            </div>
        </div>
      )}

      {/* Import Modal */}
      {showImportModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
           <div className="bg-white dark:bg-slate-800 rounded-lg shadow-xl w-full max-w-lg p-6 border border-slate-200 dark:border-slate-700 flex flex-col h-[80vh]">
              <div className="flex justify-between items-center mb-4">
                 <h3 className="text-lg font-bold text-slate-900 dark:text-white">Importar Plano de Contas</h3>
                 <button onClick={() => setShowImportModal(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"><X size={20} /></button>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">Formato: <code>conta;codigo;nome;Tipo;Analitica(1 ou 0)</code>.<br/>Ex: <code>101;1.1.01.01;Caixa;Ativo;1</code></p>
              <textarea 
                className="flex-1 w-full p-2 border border-slate-300 dark:border-slate-600 rounded text-xs font-mono bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-app-blue mb-4"
                value={importContent}
                onChange={e => setImportContent(e.target.value)}
                placeholder="1;1;ATIVO;Ativo;0&#10;10;1.1;Circulante;Ativo;0"
              />
              <div className="flex justify-end gap-2">
                 <button onClick={() => setShowImportModal(false)} className="px-4 py-2 text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 rounded">Cancelar</button>
                 <button onClick={handleImport} className="px-4 py-2 text-sm text-white bg-app-blue hover:bg-blue-600 rounded shadow-sm">Processar</button>
              </div>
           </div>
        </div>
      )}

      {/* Edit/Create Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-slate-800 rounded-lg shadow-xl w-full max-w-md p-6 border border-slate-200 dark:border-slate-700">
            <div className="flex justify-between items-center mb-4">
               <h3 className="text-lg font-bold text-slate-900 dark:text-white">{editingId ? 'Editar Conta' : 'Cadastrar Nova Conta'}</h3>
               <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"><X size={20} /></button>
            </div>
            
            <form onSubmit={handleSubmit} className="space-y-4">
              {!editingId && (
                  <div className="bg-blue-50 dark:bg-blue-900/20 p-3 rounded-lg border border-blue-100 dark:border-blue-800">
                      <label className="block text-xs font-bold text-blue-700 dark:text-blue-300 mb-1">Selecionar Grupo Pai (Sugestão)</label>
                      <select 
                          className="w-full px-2 py-1.5 border border-blue-200 dark:border-blue-700 rounded text-sm bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                          value={selectedParentId}
                          onChange={(e) => handleParentChange(e.target.value)}
                      >
                          <option value="">-- Selecione para gerar código --</option>
                          {syntheticAccounts.map(acc => <option key={acc.id} value={acc.id}>{acc.code} - {acc.name}</option>)}
                      </select>
                  </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Conta Reduzida</label>
                    <input 
                        type="text" 
                        required
                        placeholder="Ex: 101"
                        className={`w-full px-3 py-2 border rounded text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-app-blue font-mono ${checkNumberExists(accountNumber) ? 'border-red-500' : 'border-slate-300 dark:border-slate-600'}`}
                        value={accountNumber}
                        onChange={e => setAccountNumber(e.target.value)}
                    />
                    {checkNumberExists(accountNumber) && <div className="text-xs text-red-500 mt-1">Já existe.</div>}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Código Hierárquico</label>
                    <input 
                        type="text" 
                        required
                        placeholder="Ex: 1.1.01.01"
                        className={`w-full px-3 py-2 border rounded text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-app-blue font-mono ${checkCodeExists(code) ? 'border-red-500' : 'border-slate-300 dark:border-slate-600'}`}
                        value={code}
                        onChange={e => setCode(e.target.value)}
                    />
                  </div>
              </div>
              
              {/* Validation Messages */}
              <div className="text-xs">
                 {parentInfo.status === 'valid' && parentInfo.account && (
                     <div className="p-2 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 rounded border border-blue-100 dark:border-blue-800 flex items-start">
                         <CheckCircle size={14} className="mr-2 mt-0.5 shrink-0" />
                         <div><strong>Pai:</strong> {parentInfo.account.code} - {parentInfo.account.name}</div>
                     </div>
                 )}
                 {parentInfo.status === 'missing' && (
                     <div className="p-2 bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400 rounded border border-amber-100 dark:border-amber-800 flex items-start">
                         <AlertTriangle size={14} className="mr-2 mt-0.5 shrink-0" />
                         <div>Conta Pai ({getParentCode(code)}) não existe.</div>
                     </div>
                 )}
                 {parentInfo.status === 'error_analytical' && (
                     <div className="p-2 bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 rounded border border-red-100 dark:border-red-800">
                         A conta pai é analítica.
                     </div>
                 )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Nome da Conta</label>
                <input 
                  type="text" required
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-app-blue"
                  value={name} onChange={e => setName(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Tipo</label>
                    <select 
                      className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                      value={type} onChange={e => setType(e.target.value as AccountType)}
                    >
                      {Object.values(AccountType).map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                </div>
                <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Classificação</label>
                    <select 
                      className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                      value={isAnalytical ? 'analitica' : 'sintetica'} onChange={e => setIsAnalytical(e.target.value === 'analitica')}
                    >
                      <option value="analitica">Analítica</option>
                      <option value="sintetica">Sintética</option>
                    </select>
                </div>
              </div>

              <div className="flex justify-end space-x-3 mt-6 pt-4 border-t border-slate-100 dark:border-slate-700">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 rounded" disabled={isSubmitting}>Cancelar</button>
                <button type="submit" className="px-4 py-2 text-sm text-white bg-app-blue hover:bg-blue-700 rounded shadow-sm disabled:opacity-50" disabled={isSubmitting || hasCriticalError}>
                  {isSubmitting ? 'Salvando...' : (editingId ? 'Atualizar' : 'Salvar')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};