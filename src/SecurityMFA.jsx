import React, { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { ShieldCheck, Smartphone, RefreshCw, CheckCircle2, AlertTriangle } from 'lucide-react';
import './MFA.css';

export default function SecurityMFA() {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [factors, setFactors] = useState([]);
  const [enrollment, setEnrollment] = useState(null);
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadFactors = async () => {
    setLoading(true);
    setError('');
    try {
      const { data, error: factorsError } = await supabase.auth.mfa.listFactors();
      if (factorsError) throw factorsError;
      setFactors((data?.totp || []).filter(item => item.status === 'verified'));
    } catch (err) {
      setError(err.message || 'Não foi possível consultar os autenticadores.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadFactors(); }, []);

  const startEnrollment = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const { data, error: enrollError } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'B&L Studio - Google Authenticator'
      });
      if (enrollError) throw enrollError;
      setEnrollment({ id: data.id, qrCode: data.totp?.qr_code, secret: data.totp?.secret });
      setCode('');
    } catch (err) {
      setError(err.message || 'Não foi possível iniciar o cadastro.');
    } finally {
      setBusy(false);
    }
  };

  const confirmEnrollment = async (event) => {
    event.preventDefault();
    if (!enrollment?.id) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
        factorId: enrollment.id
      });
      if (challengeError) throw challengeError;
      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId: enrollment.id,
        challengeId: challenge.id,
        code: code.trim()
      });
      if (verifyError) throw verifyError;
      setEnrollment(null);
      setCode('');
      setMessage('Google Authenticator ativado. Esta sessão foi elevada para AAL2.');
      await loadFactors();
    } catch (err) {
      setError(err.message || 'Código inválido. Confira o horário do celular e tente novamente.');
    } finally {
      setBusy(false);
    }
  };

  const cancelEnrollment = async () => {
    if (!enrollment?.id) return;
    setBusy(true);
    setError('');
    try {
      const { error: unenrollError } = await supabase.auth.mfa.unenroll({ factorId: enrollment.id });
      if (unenrollError) throw unenrollError;
      setEnrollment(null);
      setCode('');
    } catch (err) {
      setError(err.message || 'Não foi possível cancelar o cadastro pendente.');
    } finally {
      setBusy(false);
    }
  };

  const qrSrc = enrollment?.qrCode
    ? (enrollment.qrCode.startsWith('data:')
      ? enrollment.qrCode
      : `data:image/svg+xml;utf8,${encodeURIComponent(enrollment.qrCode)}`)
    : '';

  return (
    <section className="mfa-security-card">
      <div className="mfa-security-heading">
        <div className="mfa-security-icon"><ShieldCheck size={22} /></div>
        <div>
          <h3>Autenticação em dois fatores</h3>
          <p>Adicione uma segunda confirmação pelo Google Authenticator para proteger o acesso administrativo.</p>
        </div>
      </div>

      {message && <div className="mfa-message success"><CheckCircle2 size={17} />{message}</div>}
      {error && <div className="mfa-message error"><AlertTriangle size={17} />{error}</div>}

      {loading ? <div className="mfa-loading">Consultando fatores de segurança...</div> : (
        <>
          {factors.length > 0 ? (
            <div className="mfa-active-state">
              <CheckCircle2 size={20} />
              <div><strong>Autenticador ativo</strong><span>{factors.map(item => item.friendly_name || 'Aplicativo autenticador').join(', ')}</span></div>
            </div>
          ) : !enrollment ? (
            <div className="mfa-enroll-intro">
              <div className="mfa-enroll-copy"><Smartphone size={20} /><span>Você ainda não cadastrou um aplicativo autenticador nesta conta.</span></div>
              <button type="button" onClick={startEnrollment} disabled={busy}>{busy ? 'Preparando...' : 'Configurar Google Authenticator'}</button>
            </div>
          ) : (
            <div className="mfa-enrollment">
              <ol>
                <li>Abra o Google Authenticator no celular e toque em <strong>+</strong>.</li>
                <li>Escolha <strong>Ler código QR</strong> e escaneie o código abaixo.</li>
                <li>Digite o código de seis dígitos gerado pelo aplicativo.</li>
              </ol>
              {qrSrc && <div className="mfa-qr-wrap"><img src={qrSrc} alt="QR Code para cadastrar o Google Authenticator" /></div>}
              {enrollment.secret && <details className="mfa-secret"><summary>Não consegue ler o QR Code?</summary><p>Adicione esta chave manualmente no aplicativo:</p><code>{enrollment.secret}</code></details>}
              <form onSubmit={confirmEnrollment} className="mfa-code-form">
                <label htmlFor="mfa-enroll-code">Código de seis dígitos</label>
                <input id="mfa-enroll-code" value={code} onChange={e => setCode(e.target.value.replace(/\\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="000000" required />
                <div className="mfa-actions">
                  <button type="submit" disabled={busy || code.length !== 6}>{busy ? 'Verificando...' : 'Confirmar e ativar'}</button>
                  <button type="button" className="mfa-secondary" disabled={busy} onClick={cancelEnrollment}>Cancelar</button>
                </div>
              </form>
            </div>
          )}
        </>
      )}
      <button type="button" className="mfa-refresh" onClick={loadFactors} disabled={loading || busy}><RefreshCw size={14} /> Atualizar status</button>
    </section>
  );
}
