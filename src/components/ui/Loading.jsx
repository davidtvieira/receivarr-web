import Spinner from './Spinner.jsx';
import './ui.css';

// Loading states: the spinner alone. Only the opening screen says what it is loading (app/LoadingText.jsx). Skeleton: small, where a value will appear (inline).
// Loading: centred in a whole area (a page, a list, a dialog's body).
export const Skeleton = () => <span className="skel"><Spinner size={14} /></span>;
export default function Loading() {
  return <div className="loading"><Spinner /></div>;
}
