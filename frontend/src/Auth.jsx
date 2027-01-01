import { useEffect, useState } from 'react';
import { api } from './api.js';
import Icon, { Logo } from './icons.jsx';

export default function Auth({ reg, onDone, onBack, backLabel = 'Назад' }) {
  const [mode, setMode] = useState(reg ? 'register' : 'login'); // login | register | verify | forgot | reset
  const [f, setF] = useState({ email: '', password: '', name: '' }), [code, setCode] = useState(''), [show, setShow] = useState(false);
  const [err, setErr] = useState(''), [info, setInfo] = useState(''), [busy, setBusy] = useState(false), [wait, setWait] = useState(0);
  useEffect(() => { if (wait > 0) { const t = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(t); } }, [wait]);

  const go = next => { setMode(next); setErr(''); setInfo(''); setCode(''); };
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const email = () => f.email.trim().toLowerCase();
  const resend = async path => {
    setErr(''); setWait(60);
    try { await api(path, 'POST', { email: email() }); } catch (x) { setErr(x.message); }
  };
  const submit = async e => {
    e.preventDefault(); setBusy(true); setErr(''); setInfo('');
    const creds = { email: email(), password: f.password };
    try {
      if (mode === 'login') { await api('/auth/login', 'POST', creds); await onDone(); }
      else if (mode === 'register') { await api('/auth/register', 'POST', { ...creds, name: f.name }); go('verify'); setWait(60); }
      else if (mode === 'verify') { await api('/auth/verify-email', 'POST', { ...creds, code }); await onDone(); }
      else if (mode === 'forgot') { const r = await api('/auth/forgot-password', 'POST', { email: email() }); setF({ ...f, password: '' }); go('reset'); setInfo(r.message); setWait(60); }
      else { await api('/auth/reset-password', 'POST', { ...creds, code }); setF({ ...f, password: '' }); go('login'); setInfo('Пароль изменён. Войдите с новым паролем.'); }
    } catch (x) {
      if (x.message === 'Подтвердите email') { go('verify'); await resend('/auth/resend-code'); }
      else setErr(x.message);
    }
    setBusy(false);
  };
  const emailField = <label>Email<input type="email" value={f.email} onChange={set('email')} autoComplete="email" required /></label>;
  const codeField = <label>Код из 6 цифр<input value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required autoFocus /></label>;
  const passField = label => <label>{label}<span className="pass">
    <input type={show ? 'text' : 'password'} value={f.password} onChange={set('password')} minLength={8} maxLength={128} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required />
    <button type="button" aria-label={show ? 'Скрыть пароль' : 'Показать пароль'} aria-pressed={show} onClick={() => setShow(!show)}><Icon name={show ? 'eyeoff' : 'eye'} /></button></span></label>;
  const again = path => <button type="button" disabled={wait > 0} onClick={() => resend(path)}>{wait > 0 ? `Отправить повторно через ${wait} с` : 'Отправить код повторно'}</button>;
  const submitText = { login: 'Войти', register: 'Зарегистрироваться', verify: 'Подтвердить', forgot: 'Отправить код', reset: 'Сбросить пароль' }[mode];
  const main = mode === 'login' || mode === 'register';

  return <form className="card stack narrow screen" onSubmit={submit}>
    <Logo />
    {main && <div className="grid2">{[['login', 'Вход'], ['register', 'Регистрация']].map(([m, t]) =>
      <button type="button" key={m} aria-pressed={mode === m} onClick={() => go(m)}>{t}</button>)}</div>}
    {mode === 'verify' && <p>Введите код из письма на {email()}. Проверьте и «Спам». Если аккаунт уже был, придёт письмо об этом.</p>}
    {mode === 'forgot' && <p>Укажите email аккаунта, мы отправим код для сброса пароля.</p>}
    {info && <p role="status">{info}</p>}
    {mode === 'register' && <label>Имя<input value={f.name} onChange={set('name')} minLength={2} maxLength={30} required /></label>}
    {(main || mode === 'forgot') && emailField}
    {(mode === 'verify' || mode === 'reset') && codeField}
    {main && passField('Пароль (от 8 символов)')}
    {mode === 'reset' && passField('Новый пароль (от 8 символов)')}
    {err && <p className="error" role="alert">{err}</p>}
    <button className="primary" disabled={busy}>{busy ? 'Подождите…' : submitText}</button>
    {mode === 'login' && <button type="button" className="link" onClick={() => go('forgot')}>Забыли пароль?</button>}
    {mode === 'verify' && again('/auth/resend-code')}
    {mode === 'reset' && again('/auth/forgot-password')}
    <button type="button" onClick={main ? onBack : () => go('login')}>{main ? backLabel : 'Назад ко входу'}</button>
  </form>;
}
