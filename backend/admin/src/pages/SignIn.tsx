import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import QRCode from 'qrcode';
import { api } from '../api';
import type { Me } from '../api';
import { ErrorNote } from '../ui';

interface Ticket {
  ticket: string;
  setup?: { secret: string; url: string };
  mustChangePassword: boolean;
}

export default function SignIn({ onSignedIn }: { onSignedIn: (me: Me) => void }) {
  const [step, setStep] = useState<Ticket | null>(null);
  const [qr, setQr] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { document.title = 'Sign in | CarBank Admin'; }, []);
  useEffect(() => {
    if (step?.setup) QRCode.toDataURL(step.setup.url, { margin: 1, width: 200 }).then(setQr);
  }, [step]);

  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setError('');
    if (step?.mustChangePassword && form.newPassword !== form.repeat) {
      setError('The two passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      if (!step) {
        setStep(await api<Ticket>('/auth/login', form));
      } else {
        const { code, newPassword } = form;
        const { staff } = await api<{ staff: Me }>('/auth/verify', { ticket: step.ticket, code, newPassword });
        onSignedIn(staff);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="sign-in">
      <form className="card" onSubmit={send} key={step ? 'code' : 'password'}>
        <div className="brand"><img src="/admin/car.png" alt="" />CarBank Admin</div>
        {!step ? (
          <>
            <label className="field">Email<input name="email" type="email" autoComplete="username" required autoFocus /></label>
            <label className="field">Password<input name="password" type="password" autoComplete="current-password" required /></label>
          </>
        ) : (
          <>
            {step.setup && (
              <div className="setup">
                <h2>Set up your sign-in codes</h2>
                <p>Scan this with an authenticator app, such as Google Authenticator. You will need a code from it each time you sign in.</p>
                {qr && <img src={qr} width={200} height={200} alt="QR code for your authenticator app" />}
                <p>Cannot scan? Type this key instead:</p>
                <code>{step.setup.secret.match(/.{4}/g)!.join(' ')}</code>
              </div>
            )}
            {step.mustChangePassword && (
              <>
                <label className="field">
                  Choose your own password
                  <input name="newPassword" type="password" autoComplete="new-password" minLength={12} required />
                  <small>At least 12 characters</small>
                </label>
                <label className="field">Repeat it<input name="repeat" type="password" autoComplete="new-password" required /></label>
              </>
            )}
            <label className="field">
              6-digit code from your authenticator app
              <input
                name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6}
                required autoFocus={!step.setup && !step.mustChangePassword}
              />
            </label>
          </>
        )}
        {error && <ErrorNote>{error}</ErrorNote>}
        <button className="btn primary wide" disabled={busy}>{busy ? 'Please wait...' : step ? 'Sign in' : 'Continue'}</button>
        {step && <button type="button" className="link" onClick={() => { setStep(null); setError(''); }}>Start again</button>}
      </form>
    </main>
  );
}
