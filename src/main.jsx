import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { configured, observeAuth, login, errorText } from './lib/firebase.js';
import Dashboard from './components/Dashboard.jsx';
import './styles.css';
function App() {
  const [user, setUser] = useState(undefined), [busy, setBusy] = useState(false), [error, setError] = useState('');
  useEffect(() => configured ? observeAuth(setUser) : undefined, []);
  const signIn = async kind => { setBusy(true); setError(''); try { await login(kind); } catch(e) { setError(errorText(e)); } finally { setBusy(false); } };
  if (!configured) return <main className="auth-screen"><section className="auth-card"><h1>Bookmark Vault</h1><h2>Setup required</h2><p>Configure the Firebase web app environment variables in the README, then rebuild. No live data is available yet.</p></section></main>;
  if (user === undefined) return <main className="auth-screen" role="status">Connecting…</main>;
  if (user) return <Dashboard key={user.uid} user={user}/>;
  return <main className="auth-screen"><section className="auth-card"><div className="brand-mark" aria-hidden="true">▣</div><h1>Bookmark Vault</h1><p>Save and organize your links. Privately synced across devices.</p><button className="primary" disabled={busy} onClick={() => signIn('google')}>Continue with Google</button><button disabled={busy} onClick={() => signIn('github')}>Continue with GitHub</button>{error && <p className="error" role="alert">{error}</p>}<small>Sign in to access your own bookmarks. Your library is not shared with other accounts.</small></section></main>;
}
createRoot(document.getElementById('root')).render(<React.StrictMode><App/></React.StrictMode>);
