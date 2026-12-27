import './ui.css';

// The one loading animation, as in the Android apps (core/ui/Spinner.kt): an arc in the accent colour that shoots
// forward, stretches and catches up with itself over a faint ring, with no text.
export default function Spinner({ size = 40 }) {
  return (
    <svg className="spinner" width={size} height={size} viewBox="0 0 40 40" role="status" aria-label="Loading">
      <circle className="spinner__ring" cx="20" cy="20" r="17" />
      <circle className="spinner__arc" cx="20" cy="20" r="17" pathLength="100" />
    </svg>
  );
}
