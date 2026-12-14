import React, { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { ShieldCheck, LockKeyhole, RefreshCw } from 'lucide-react';
import './MFA.css';

export default function MFAChallenge({ factor, onVerified, onSignOut }) {
  const [challengeId, setChallengeId] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [starting, setStarting] = useState(true);
  const [error, setError] = useState('');

  const requestChallenge = async () => {
    setStarting(true);
    setError('');
    try {
      const { data, error: challengeError } = await supabase.auth.mfa.challenge({ factorId: factor.id });
      if (challengeError) throw challengeError;
      setChallengeId(data.id);
    } catch (err) {
      setChallengeId('');
      setError(err.message || 'Não foi possível iniciar a verificação.');
    } finally {
      setStarting(false);
    }
  };

  useEffect(() => { requestChallenge(); }, [factor.id]);

  const verify = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId: factor.id,
        challengeId,
        code: code.trim()
      });
      if (verifyError) throw verifyError;
      onVerified();
    } catch (err) {
      setError(err.message || 'Código incorreto ou expirado. Tente novamente.');
      setCode('');
      try {
        const { data, error: challengeError } = await supabase.auth.mfa.challenge({ factorId: factor.id });
        if (challengeError) throw challengeError;
        setChallengeId(data.id);
      } catch (challengeErr) {
        setChallengeId('');
        setError((err.message || 'Código inválido.') + ' Não foi possível gerar uma nova tentativa: ' + challengeErr.message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mfa-gate-screen">
      <form className="mfa-gate-card" onSubmit={verify}>
        <div className="mfa-gate-logo">B&L</div>
        <div className="mfa-gate-icon"><ShieldCheck size={26} /></div>
        <h1>Confirme sua identidade</h1>
        <p>Digite o código de seis dígitos do Google Authenticator para acessar o B&L Studio.</p>
        <label htmlFor="mfa-login-code">Código de autenticação</label>
        <div className="mfa-gate-input-wrap">
          <LockKeyhole size={18} />
          <input id="mfa-login-code" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="000000" required disabled={starting || !challengeId} />
        </div>
        {error && <div className="mfa-gate-error">{error}</div>}
        {challengeId ? (
          <button type="submit" disabled={starting || busy || code.length !== 6}>{busy ? 'Verificando...' : 'Confirmar e entrar'}</button>
        ) : (
          <button type="button" onClick={requestChallenge} disabled={starting || busy}><RefreshCw size={15} /> Tentar novamente</button>
        )}
        <button type="button" className="mfa-gate-signout" onClick={onSignOut} disabled={busy}>Sair da conta</button>
      </form>
    </div>
  );
}
