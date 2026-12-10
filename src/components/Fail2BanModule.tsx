import React, { useState, useEffect } from 'react';
import { ShieldCheck } from 'lucide-react';
import type { Fail2BanJail } from '../services/Fail2BanService';

const Fail2BanModule: React.FC = () => {
  const [jails, setJails] = useState<Fail2BanJail[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Mock fetch for demonstration, real implementation needs service import
    setTimeout(() => {
      setJails([
        { name: 'asterisk', enabled: true, count: 15, failed: '15', banned: '3', lastAttacked: '2026-12-09T10:00:00Z' },
        { name: 'sshd', enabled: true, count: 4, failed: '4', banned: '1', lastAttacked: '2026-12-10T08:00:00Z' },
      ]);
      setLoading(false);
    }, 1000);
  }, []);

  if (loading) return <div className="p-4 text-center text-cyan-400">Carregando status Fail2Ban...</div>;

  return (
    <div className="p-4 space-y-4">
      <h2 className="text-xl font-bold text-white flex items-center gap-2"><ShieldCheck className="w-6 h-6 text-cyan-400" /> Monitor de Segurança Fail2Ban</h2>
      <p className="text-sm text-slate-400">Auditoria em tempo real das jails: {jails.map(j => j.name).join(', ')}.</p>
      
      <div className="space-y-3">
        {jails.map((jail) => (
          <div key={jail.name} className="p-3 bg-slate-800 border border-slate-700 rounded-lg shadow-lg">
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-semibold text-white">{jail.name.toUpperCase()}</h3>
              <span className="text-sm text-cyan-400">Status: {jail.enabled ? 'ATIVO' : 'INATIVO'}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs mt-2 text-slate-300">
              <span>Tentativas Falhas: <span className="font-bold text-red-400">{jail.failed}</span></span>
              <span>IPs Banidos: <span className="font-bold text-yellow-400">{jail.banned}</span></span>
            </div>
            {jail.lastAttacked && (
              <p className="text-xs text-slate-500 mt-2">Último Ataque: {new Date(jail.lastAttacked).toLocaleString()}</p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export default Fail2BanModule;