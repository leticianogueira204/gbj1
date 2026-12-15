/** Painel exclusivo do administrador (responsável). O servidor recusa qualquer chamada de quem não é admin. */
import { useEffect, useState } from 'react';
import { vehicleById, ACHIEVEMENTS, CURRENCY } from '@gbj/shared';
import { api } from '../lib/api';
import { useGame } from '../state/store';

interface Row {
  id: string; username: string; displayName: string; role: string; character: string | null; lastSeenAt: string | null;
  level: number; balance: number; missionsDone: number; missionsTotal: number; campaign: number; vehicles: string[]; achievements: string[]; playSeconds: number;
}

export function AdminScreen() {
  const [rows, setRows] = useState<Row[]>([]);
  const [msg, setMsg] = useState('');
  const [form, setForm] = useState({ username: '', password: '', displayName: '', character: 'g', guardianName: '' });
  const [invite, setInvite] = useState('');
  const [chat, setChat] = useState<{ name: string; text: string; at: number }[]>([]);
  const load = () => api<{ players: Row[] }>('/admin/players').then((r) => setRows(r.players)).catch((e) => setMsg(e.message));
  useEffect(() => { load(); }, []);
  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); setMsg(ok); load(); } catch (e) { setMsg((e as Error).message); }
  };
  return (
    <div className="screen admin">
      <div className="admin-head">
        <h1>🛡️ Painel do administrador</h1>
        <button className="btn" onClick={() => useGame.setState({ screen: useGame.getState().save ? 'game' : 'title' })}>Voltar</button>
      </div>
      {msg && <p className="notice info">{msg}</p>}
      <table className="table">
        <thead><tr><th>Jogador</th><th>Último acesso</th><th>Nível</th><th>{CURRENCY}</th><th>Missões</th><th>Campanha</th><th>Veículos</th><th>Conquistas</th><th>Tempo</th><th>Ações</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td><b>{r.displayName}</b><br /><small>{r.username} · {r.role}{r.character ? ` · ${r.character.toUpperCase()}` : ''}</small></td>
              <td>{r.lastSeenAt ? new Date(r.lastSeenAt).toLocaleString('pt-BR') : '—'}</td>
              <td>{r.level}</td>
              <td>{r.balance.toLocaleString('pt-BR')}</td>
              <td>{r.missionsDone}/{r.missionsTotal}</td>
              <td>{r.campaign}%</td>
              <td>{r.vehicles.map((v) => vehicleById(v)?.name).join(', ') || '—'}</td>
              <td title={r.achievements.map((a) => ACHIEVEMENTS[a]?.name).join(', ')}>{r.achievements.length}</td>
              <td>{Math.floor(r.playSeconds / 3600)}h{Math.floor((r.playSeconds % 3600) / 60)}m</td>
              <td className="actions">
                <button className="btn small" onClick={() => { const n = prompt('Novo nome de exibição', r.displayName); if (n) act(() => api(`/admin/users/${r.id}`, { method: 'PATCH', body: { displayName: n } }), 'Nome alterado'); }}>Renomear</button>
                <button className="btn small" onClick={() => { const p = prompt('Nova senha (mín. 6)'); if (p) act(() => api(`/admin/users/${r.id}/password`, { body: { password: p } }), 'Senha alterada'); }}>Senha</button>
                <button className="btn small danger" onClick={() => { const c = prompt(`Para REINICIAR todo o progresso de ${r.displayName}, digite REINICIAR`); if (c) act(() => api(`/admin/users/${r.id}/reset`, { body: { confirm: c } }), 'Progresso reiniciado'); }}>Reiniciar</button>
                {r.role !== 'admin' && <button className="btn small danger" onClick={() => { const c = prompt(`Para EXCLUIR a conta de ${r.displayName}, digite EXCLUIR`); if (c) act(() => api(`/admin/users/${r.id}`, { method: 'DELETE', body: { confirm: c } }), 'Conta excluída'); }}>Excluir</button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="admin-grid">
        <form className="panel" onSubmit={(e) => { e.preventDefault(); act(() => api('/admin/users', { body: form }), 'Conta criada!'); }}>
          <h3>Criar conta de jogador</h3>
          <label>Usuário<input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value.toLowerCase() })} required pattern="[a-z0-9_]{3,20}" /></label>
          <label>Senha<input value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={6} /></label>
          <label>Nome de exibição<input value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} required maxLength={24} /></label>
          <label>Personagem
            <select value={form.character} onChange={(e) => setForm({ ...form, character: e.target.value })}>
              <option value="g">G — O Animado</option><option value="b">B — O Estrategista</option><option value="j">J — O Atleta</option>
            </select>
          </label>
          <label>Nome do responsável (consentimento LGPD)<input value={form.guardianName} onChange={(e) => setForm({ ...form, guardianName: e.target.value })} required /></label>
          <p className="muted small">Ao criar a conta, você declara ser o responsável legal ou ter autorização dele. Coletamos apenas usuário, nome de exibição e progresso de jogo.</p>
          <button className="btn primary">Criar</button>
        </form>
        <div className="panel">
          <h3>Convite para visitante</h3>
          <p className="muted small">Código de uso único, válido por 24 horas. Visitantes não veem o chat privado nem dados dos jogadores.</p>
          <button className="btn" onClick={() => api('/admin/invites', { body: { hours: 24 } }).then((r) => setInvite(r.invite.code)).catch((e) => setMsg(e.message))}>Gerar convite</button>
          {invite && <p className="invite">{invite}</p>}
          <h3>Chat dos amigos (supervisão)</h3>
          <button className="btn" onClick={() => api('/admin/chat').then((r) => setChat(r.messages))}>Ver mensagens</button>
          <div className="chat-log admin-chat">
            {chat.map((m, i) => <div key={i}><small>{new Date(m.at).toLocaleString('pt-BR')}</small> <b>{m.name}:</b> {m.text}</div>)}
          </div>
        </div>
      </div>
    </div>
  );
}
