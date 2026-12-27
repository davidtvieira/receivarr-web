import './ui.css';

/** Something that is on or off, as the Android apps' switches. `label`: what it switches, read out (inside a <label> its text says it). */
export default function Switch({ on, onChange, label }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className="switch" onClick={() => onChange(!on)}><i /></button>;
}
