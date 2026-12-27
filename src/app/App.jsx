import { useCallback, useState } from 'react';
import Login from '../features/auth/Login.jsx';
import Shell from './Shell.jsx';
import Toast from '../components/ui/Toast.jsx';
import { useToast } from './useToast.js';
import { useBackendCheck } from '../hooks/useBackendCheck.js';
import { apiSession } from '../lib/dispatcharr/apiSession.js';
import { dropCred, loadCred, saveCred } from '../lib/dispatcharr/session.js';

// The sign-in screen: it checks the server answers (signed in, loading the channels says so), and has its own toast.
function SignedOut({ onLogin }) {
  const { message, kind, dismiss } = useToast();
  useBackendCheck();
  return <><Login onLogin={onLogin} /><Toast message={message} kind={kind} onDismiss={dismiss} /></>;
}

// Auth gate: the streamer credentials live in the browser; no credentials, no app.
export default function App() {
  const [cred, setCred] = useState(loadCred);
  const [fresh, setFresh] = useState(false);   // signed in just now, as against a page opened again
  const signIn = (c) => { saveCred(c); apiSession(c, true); setFresh(true); setCred(c); };
  const signOut = useCallback(() => { dropCred(); setCred(null); }, []);
  if (!cred) return <SignedOut onLogin={signIn} />;
  return <Shell key={cred.u} cred={cred} fresh={fresh} onSignOut={signOut} />;
}
