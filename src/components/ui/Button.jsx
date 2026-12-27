import Spinner from './Spinner.jsx';
import { Close } from './Icons.jsx';
import './ui.css';

// Every button has an icon. variant, by what it does, as the Android apps' buttons (core/ui/Buttons.kt):
//   'action' any normal action: the accent   'default' a minor extra: a faint grey tint   'danger' deletes or stops something: red
//   'warning' puts right what a warning is about, inside it: yellow   CancelButton leaves without doing anything: no fill
//   'ghost' and 'icon' (icon only) sit in bars. `active` marks a selected toggle.
// `loading`: what it started is still running. A spinner takes the icon's place and pressing again does nothing, but it
// is not disabled: it keeps the focus.
export default function Button({ variant = 'default', active = false, loading = false, icon, className = '', children, onClick, ...rest }) {
  const cls = ['btn', `btn--${variant}`, active && 'is-active', loading && 'is-loading', className].filter(Boolean).join(' ');
  // Also stops a form being sent twice: Enter in a field presses its submit button.
  const press = loading ? (e) => e.preventDefault() : onClick;
  return (
    <button type="button" className={cls} aria-busy={loading || undefined} aria-disabled={loading || undefined} onClick={press} {...rest}>
      {loading ? <Spinner size={16} /> : icon}{children}
    </button>
  );
}

export const CancelButton = (props) => <Button variant="cancel" icon={<Close size={16} />} {...props}>Cancel</Button>;
