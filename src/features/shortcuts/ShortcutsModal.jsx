import { config } from '../../lib/config.js';
import { useEffect, useState } from 'react';
import { supportsVersion } from '../../lib/version.js';
import Modal from '../../components/ui/Modal.jsx';
import { LogoMark } from '../../components/ui/Icons.jsx';
import { SHORTCUT_GROUPS } from './shortcuts.js';
import './ShortcutsModal.css';

const AboutRow = ({ k, children }) => <div className="aboutm__row"><dt>{k}</dt><dd>{children}</dd></div>;
const Keys = ({ text }) => (Array.isArray(text) ? text : text.split(' ')).map((w, i) => (/^(or|and)$/.test(w) ? <i key={i}>{w}</i> : <kbd key={i}>{w}</kbd>));

// part 'about': this app and the Dispatcharr it talks to (the sidebar's ? button).
// part 'keys': the keyboard shortcuts (the ? key, or the keyboard button in the top bar).
export default function ShortcutsModal({ part = 'keys', onClose }) {
  const [dv, setDv] = useState('');
  const [sv, setSv] = useState('');   // the Dispatcharr version this build supports
  useEffect(() => { fetch('/about.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : {})).then((j) => { setDv(j.dispatcharr || ''); setSv(j.supported || ''); }).catch(() => {}); }, []);
  return (
    <Modal title={part === 'about' ? 'About' : 'Keyboard shortcuts'} bare={part === 'about'} onClose={onClose}>   {/* About: no title bar, just the round close button */}
      {part === 'about' && <>
      <div className="aboutm">
        <LogoMark size={64} />
        <div>
          <div className="aboutm__name">Receivarr</div>
          <div className="aboutm__ver">v{__VERSION__} · <span>{"Built " + __BUILD__ + " UTC"}</span></div>
        </div>
      </div>
      <p className="aboutm__tagline">A web player for live TV: guide, catch-up and Multiview.</p>
      <p className="aboutm__legal">Receivarr does not provide any channels, streams or content, and does not support piracy. It only plays the sources you connect it to. Use it only with sources you have the right to watch: you are responsible for what you add and watch.</p>

      {config.source !== 'm3u' && (
      <section className="aboutm__sec">
        <h3 className="label">Dispatcharr</h3>
        <dl className="aboutm__rows">
          <AboutRow k="Running">{dv ? <>v{dv} {sv && <span className={'aboutm__pill is-' + (supportsVersion(dv, sv) ? 'ok' : 'bad')}>{supportsVersion(dv, sv) ? 'Supported' : 'Not supported'}</span>}</> : '—'}</AboutRow>
          <AboutRow k="Supported version">{sv ? 'v' + sv : '—'}</AboutRow>
        </dl>
      </section>
      )}
      </>}
      {part === 'keys' && (
      <div className="shortcuts">
        {SHORTCUT_GROUPS.map(([title, rows]) => (
          <section key={title} className={title === 'Remote control' ? 'is-wide' : undefined}>
            <h3 className="label">{title}</h3>
            {rows.map(([keys, what]) => (
              <div className="shortcuts__row" key={String(keys)}><span className="shortcuts__keys"><Keys text={keys} /></span><span>{what}</span></div>
            ))}
          </section>
        ))}
      </div>
      )}
    </Modal>
  );
}
