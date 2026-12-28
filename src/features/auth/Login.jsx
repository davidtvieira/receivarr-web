import { useState } from 'react';
import Button from '../../components/ui/Button.jsx';
import { LogIn, LogoMark } from '../../components/ui/Icons.jsx';
import { config } from '../../lib/config.js';
import { playlistCred, serverCred, xcLogin } from '../../lib/dispatcharr/session.js';
import { plainHttp } from '../../lib/plainHttp.js';
import './Login.css';

// A small button whose note shows on hover, or on focus (a tap).
const Hint = ({ className, label, children }) => (
  <button type="button" className={'hint ' + className}>
    {label}<span className="hint__box" role="tooltip">{children}</span>
  </button>
);

export default function Login({ onLogin }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const playlists = config.sources.m3u;
  const modes = playlists ? [['login', 'Xtream Codes'], ['m3u', 'M3U link']] : [];   // with Dispatcharr set on the server there is nothing to choose
  const [mode, setMode] = useState(playlists ? 'login' : 'dispatcharr');
  const m3u = mode === 'm3u';

  async function submit(e) {
    e.preventDefault();
    const f = new FormData(e.target);
    setError(''); setBusy(true);
    try {
      const cred = m3u ? playlistCred(String(f.get('m3u')), String(f.get('xmltv')))
        : mode === 'login' ? serverCred(String(f.get('server')), String(f.get('username')), String(f.get('password')))
        : { u: f.get('username'), p: f.get('password') };
      onLogin(await xcLogin(cred));
    }
    catch (err) { setError(err.message); setBusy(false); }
  }

  return (
    <div className="login">
      <form className="login__card" onSubmit={submit}>
        <div className="login__brand"><LogoMark size={40} /><span>Receivarr</span><Hint className="login__tag" label="Beta"><strong>Beta version.</strong> This app is still in development: expect bugs and changes, and some channels may not play.</Hint></div>
        <p className="login__using" role="note">
          <strong>{config.sources.dispatcharr ? 'Dispatcharr mode' : 'Simple mode'}</strong>
          {config.companion !== 'none' && (
            <span className={'login__with' + (config.companion === 'down' ? ' is-down' : '')}>{config.companion === 'down' ? 'Companion not answering' : 'with companion'}</span>
          )}
        </p>
        {playlists && (
          <div className="chips login__modes" role="radiogroup" aria-label="Sign-in mode">
            {modes.map(([id, name]) => (
              <button key={id} type="button" role="radio" aria-checked={mode === id} className={'chip' + (mode === id ? ' is-on' : '')} onClick={() => { setMode(id); setError(''); }}>{name}</button>
            ))}
          </div>
        )}
        {m3u ? (<>
          <p className="login__hint">Add the full link to your M3U playlist.</p>
          <label className="field">Playlist address
            <input name="m3u" type="url" placeholder="http://server:port/get.php?username=…&password=…&type=m3u_plus" autoCapitalize="none" spellCheck="false" required />
          </label>
          <label className="field">Guide address (XMLTV), if the playlist does not name one
            <input name="xmltv" type="url" placeholder="optional" autoCapitalize="none" spellCheck="false" />
          </label>
        </>) : (<>
          <p className="login__hint">{mode === 'login' ? 'Add your list with your provider\'s server, username and password.' : 'Sign in with your Dispatcharr username and IPTV (XC) password.'}</p>
          {mode === 'login' && (
            <label className="field">Server address
              <input name="server" type="text" inputMode="url" placeholder="http://server:port" autoCapitalize="none" spellCheck="false" required />
            </label>
          )}
          <label className="field">Username
            <input name="username" autoComplete="username" autoCapitalize="none" required />
          </label>
          <label className="field">Password
            <input name="password" type="password" autoComplete="current-password" required />
          </label>
        </>)}
        <p className="login__error" role="alert">{error}</p>
        <Button type="submit" variant="action" loading={busy} icon={<LogIn size={16} />}>{playlists ? 'Add playlist' : 'Sign in'}</Button>
        {plainHttp(location) && <p className="login__note login__http" role="note">This page uses http, so others on this network could read your password.</p>}
        <p className="login__note">Your details are only sent to this server, and this browser keeps them in a form only the server can read.</p>
        <p className="login__alpha" role="note">Receivarr does not provide any channels, streams or content, and does not support piracy. It only plays the sources you connect it to. Use it only with sources you have the right to watch: you are responsible for what you add and watch.</p>
      </form>
    </div>
  );
}
