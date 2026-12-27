import { copyText } from '../lib/clipboard.js';
import Button from '../components/ui/Button.jsx';
import { CopyIcon, RefreshIcon } from '../components/ui/Icons.jsx';
import { Component } from 'react';
import { config } from '../lib/config.js';
import { buildReport } from './debugReport.js';
import { crashReport } from './crashReport.js';

// If the app crashes while drawing, show a message with Reload instead of a blank page, and a button that copies a report
// of it, with addresses and logins blanked. In debug mode the report is the full one, and the error is shown too.
export default class ErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { error: null, stack: '', copied: false }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error, info) { this.setState({ stack: info?.componentStack || '' }); console.error('App crashed:', error); }
  copy = async () => {
    const { error, stack } = this.state;
    const text = config.debug
      ? JSON.stringify(await buildReport({ crash: { message: String(error?.message || error), stack: error?.stack, componentStack: stack } }), null, 2)
      : crashReport({ error, componentStack: stack, version: __VERSION__ + ' (' + __BUILD__ + ')', agent: navigator.userAgent });
    this.setState((await copyText(text)) ? { copied: true } : { text });   // no way to copy: shown to do it by hand
  };
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="crash">
        <div className="crash__card">
          <h1>Something went wrong</h1>
          <p>The app hit an error and stopped drawing this page. Reloading usually fixes it.</p>
          <div className="crash__actions">
            <Button variant="action" onClick={() => location.reload()} icon={<RefreshIcon size={16} />}>Reload</Button>
            <Button onClick={this.copy} icon={<CopyIcon size={16} />}>{this.state.copied ? 'Report copied' : 'Copy bug report'}</Button>
          </div>
          {(config.debug || this.state.text) && <pre className="crash__err">{this.state.text || String(this.state.error?.stack || this.state.error) + this.state.stack}</pre>}
        </div>
      </div>
    );
  }
}
