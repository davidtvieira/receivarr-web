const base = { width: 18, height: 18, viewBox: '0 0 24 24', 'aria-hidden': true, focusable: false };
const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' };
const Svg = ({ size, children, solid }) => (
  <svg {...base} {...(size ? { width: size, height: size } : {})} {...(solid ? { fill: 'currentColor' } : line)}>{children}</svg>
);

export const Play = (p) => <Svg solid {...p}><path d="M7 5v14l12-7z" /></Svg>;
export const Pause = (p) => <Svg solid {...p}><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></Svg>;
export const Volume = (p) => <Svg {...p}><path d="M4 9v6h4l5 4V5L8 9H4z" /><path d="M16.5 9a4 4 0 0 1 0 6" /></Svg>;
export const Muted = (p) => <Svg {...p}><path d="M4 9v6h4l5 4V5L8 9H4z" /><path d="M17 9l4 6M21 9l-4 6" /></Svg>;
export const Rotate = (p) => <Svg {...p}><rect x="7" y="3" width="10" height="18" rx="2" /><path d="M3 13a9 9 0 0 0 6 7.5" /><path d="M3 17v-4h4" /></Svg>;
export const Fullscreen = (p) => <Svg {...p}><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></Svg>;
export const History = (p) => <Svg {...p}><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /><path d="M12 7v5l3 2" /></Svg>;
export const Search = (p) => <Svg {...p}><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></Svg>;
export const Star = (p) => <Svg {...p}><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" /></Svg>;
export const StarFilled = (p) => <Svg solid {...p}><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" /></Svg>;
export const Menu = (p) => <Svg {...p}><path d="M4 6h16M4 12h16M4 18h16" /></Svg>;
export const CastIcon = (p) => <Svg {...p}><path d="M3 18a3 3 0 0 1 3 3M3 14a7 7 0 0 1 7 7M3 10a11 11 0 0 1 11 11" /><path d="M3 6V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-3" /></Svg>;
export const TvIcon = (p) => <Svg {...p}><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M8 3l4 4 4-4" /></Svg>;
export const AirPlay = (p) => <Svg {...p}><path d="M6 17H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-1" /><path d="M12 15l5 6H7z" /></Svg>;
export const Grid = (p) => <Svg {...p}><rect x="3" y="3" width="8" height="8" rx="1.5" /><rect x="13" y="3" width="8" height="8" rx="1.5" /><rect x="3" y="13" width="8" height="8" rx="1.5" /><rect x="13" y="13" width="8" height="8" rx="1.5" /></Svg>;
export const List = (p) => <Svg {...p}><path d="M9 6h12M9 12h12M9 18h12" /><path d="M4 6h.01M4 12h.01M4 18h.01" /></Svg>;
export const Home = (p) => <Svg {...p}><path d="M3 11l9-7 9 7" /><path d="M5 10v10h5v-6h4v6h5V10" /></Svg>;
export const GuideIcon = (p) => <Svg {...p}><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M3 9h18M8 2v4M16 2v4M7 13h4M7 17h7M14 13h3" /></Svg>;
export const Compass = (p) => <Svg {...p}><circle cx="12" cy="12" r="9" /><path d="M15.5 8.5l-2 5-5 2 2-5z" /></Svg>;
export const ArrowLeft = (p) => <Svg {...p}><path d="M19 12H5M11 6l-6 6 6 6" /></Svg>;
export const Expand = (p) => <Svg {...p}><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" /></Svg>;
export const Plus = (p) => <Svg {...p}><path d="M12 5v14M5 12h14" /></Svg>;
export const DeintIcon = (p) => <Svg {...p}><path d="M4 6h16M4 10h16M4 14h16M4 18h16" strokeDasharray="3 2" /></Svg>;
export const ListIcon = (p) => <Svg {...p}><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" /></Svg>;
export const UserIcon = (p) => <Svg {...p}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="10" r="3" /><path d="M6.2 18.4a7 7 0 0 1 11.6 0" /></Svg>;
export const RefreshIcon = (p) => <Svg {...p}><path d="M20 11a8 8 0 1 0-2.3 6.2" /><path d="M20 4.5V11h-6.5" /></Svg>;
export const LogOut = (p) => <Svg {...p}><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M9 8l-4 4 4 4M5 12h11" /></Svg>;
export const SettingsIcon = (p) => <Svg {...p}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1.08-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1.08 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></Svg>;
export const DownloadIcon = (p) => <Svg {...p}><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></Svg>;
export const SkipPrev = (p) => <Svg solid {...p}><path d="M7 5h2v14H7zM20 5v14L10 12z" /></Svg>;
export const SkipNext = (p) => <Svg solid {...p}><path d="M15 5h2v14h-2zM4 5l10 7L4 19z" /></Svg>;
export const AspectIcon = (p) => <Svg {...p}><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M7 10v4M17 10v4" /></Svg>;
export const TracksIcon = (p) => <Svg {...p}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M7 15h4M13 15h4M7 11h2M12 11h5" /></Svg>;
export const RecordIcon = (p) => <Svg {...p}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4" fill="currentColor" /></Svg>;
export const Close = (p) => <Svg {...p}><path d="M6 6l12 12M18 6L6 18" /></Svg>;
export const ChevronLeft = (p) => <Svg {...p}><path d="M15 6l-6 6 6 6" /></Svg>;
export const ChevronRight = (p) => <Svg {...p}><path d="M9 6l6 6-6 6" /></Svg>;

// Brand mark: Dispatcharr's play mark with a WEB tag. Always the original colours.
// `tag` off draws the bare mark (for tiny spots).
// The app mark, as on the Android TV app (design/logo.svg there): a dark tile with an eye in the accent colour.
export const LogoMark = ({ size = 28 }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="logomark">
    <defs>
      <linearGradient id="lm-tile" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#30343c" /><stop offset="1" stopColor="#22252b" /></linearGradient>
      <linearGradient id="lm-eye" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="color-mix(in srgb, var(--accent) 78%, #fafafa)" /><stop offset="1" stopColor="color-mix(in srgb, var(--accent) 88%, #0b0b0d)" /></linearGradient>
    </defs>
    <path d="M20 4h24a16 16 0 0 1 16 16v24a16 16 0 0 1-16 16H20A16 16 0 0 1 4 44V20A16 16 0 0 1 20 4Z" fill="url(#lm-tile)" stroke="rgba(250,250,250,.08)" />
    <path d="M32 19c-9 0-15.4 3.7-18.1 8q-.45.75 0 1.5c2.8 5.7 9.2 11.2 18.1 11.2s15.3-5.5 18.1-11.2q.45-.75 0-1.5c-2.7-4.3-9.1-8-18.1-8Z" fill="url(#lm-eye)" />
    <circle cx="32" cy="28.8" r="6" fill="#292c33" />
    <circle cx="33.8" cy="26.6" r="2.1" fill="#fafafa" />
    <rect x="24" y="45.75" width="16" height="3.5" rx="1.75" fill="url(#lm-eye)" />
  </svg>
);
export const MiniPlayer = (p) => <Svg {...p}><path d="M21 11V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5" /><rect x="14" y="14" width="7" height="6" rx="1" /><path d="M7 8l5 5M12 9v4H8" /></Svg>;
export const ChevronUp = (p) => <Svg {...p}><path d="M6 15l6-6 6 6" /></Svg>;
export const ChevronDown = (p) => <Svg {...p}><path d="M6 9l6 6 6-6" /></Svg>;
export const ClockIcon = (p) => <Svg {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></Svg>;
export const CalendarIcon = (p) => <Svg {...p}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></Svg>;
export const InfoIcon = (p) => <Svg {...p}><circle cx="12" cy="12" r="9" /><path d="M12 11v5" /><path d="M12 7.5h.01" /></Svg>;
// Rewind and forward: a circular arrow with the step inside, unlike the channel buttons' triangles.
const Step = ({ size, step, turn, head }) => (
  <Svg size={size}><path d={turn} /><path d={head} />
    <text x="12" y="12.5" textAnchor="middle" dominantBaseline="central" fill="currentColor" stroke="none" fontSize={String(step).length > 2 ? 6.2 : 7} fontWeight="700">{step}</text></Svg>
);
export const Rewind = (p) => <Step {...p} turn="M3 12a9 9 0 1 0 3-6.7L3 8" head="M3 3v5h5" />;
export const Forward = (p) => <Step {...p} turn="M21 12a9 9 0 1 1-3-6.7L21 8" head="M21 3v5h-5" />;
export const Check = (p) => <Svg {...p}><path d="M5 12.5l4.5 4.5L19 7.5" /></Svg>;
export const Trash = (p) => <Svg {...p}><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" /></Svg>;
export const StopIcon = (p) => <Svg solid {...p}><rect x="6" y="6" width="12" height="12" rx="2" /></Svg>;
export const LogIn = (p) => <Svg {...p}><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M4 12h11M11 8l4 4-4 4" /></Svg>;
export const LockIcon = (p) => <Svg {...p}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></Svg>;
export const LockOpen = (p) => <Svg {...p}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 7.5-2" /></Svg>;
export const KeyIcon = (p) => <Svg {...p}><circle cx="8" cy="15" r="4" /><path d="M11 12l9-9M16 7l3 3" /></Svg>;
export const Checklist = (p) => <Svg {...p}><path d="M12 7h9M12 17h9M3 7l2 2 4-4M3 17l2 2 4-4" /></Svg>;
export const KeyboardIcon = (p) => <Svg {...p}><rect x="2" y="6" width="20" height="12" rx="2" /><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h8" /></Svg>;
export const CopyIcon = (p) => <Svg {...p}><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" /></Svg>;
