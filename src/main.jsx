import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/geist';
import { configured, observeAuth, login, errorText } from './lib/firebase.js';
import Dashboard from './components/Dashboard.jsx';
import { Logo } from './components/Icon.jsx';
import SignIn from './components/SignIn.jsx';
import './styles.css';
import {readTheme} from './lib/settings.js';
document.documentElement.dataset.theme=readTheme();
function App() {
  const [user, setUser] = useState(undefined), [busy, setBusy] = useState(false), [error, setError] = useState('');
  useEffect(() => configured ? observeAuth(setUser) : undefined, []);
  const signIn = async kind => { setBusy(true); setError(''); try { await login(kind); } catch(e) { setError(errorText(e)); } finally { setBusy(false); } };
  if (!configured) return <main className="center-screen"><section className="setup"><Logo size={44}/><h1>Finish setting up</h1><p>Bookmark Vault is not connected to Firebase yet. Add the web app settings listed in the README, then rebuild.</p></section></main>;
  if (user === undefined) return <main className="center-screen" role="status"><span className="connecting"><Logo size={44}/><span className="sr-only">Connecting</span></span></main>;
  if (user) return <Dashboard key={user.uid} user={user}/>;
  return <SignIn busy={busy} error={error} signIn={signIn}/>;
}
createRoot(document.getElementById('root')).render(<React.StrictMode><App/></React.StrictMode>);
