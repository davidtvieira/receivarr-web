import { Compass, GuideIcon, Home, LogoMark, RecordIcon, Search, SettingsIcon, UserIcon } from '../../components/ui/Icons.jsx';
import { config } from '../../lib/config.js';
import './NavRail.css';

export const SECTIONS = [
  { id: 'home', name: 'Home', Icon: Home },
  { id: 'explore', name: 'Explore', Icon: Compass },
  { id: 'guide', name: 'TV Guide', Icon: GuideIcon },
  { id: 'search', name: 'Search', Icon: Search },
  { id: 'recs', name: 'Recordings', Icon: RecordIcon, needs: 'recordings' },   // only when the viewer's Dispatcharr user has DVR access
];
export const sectionsShown = (shown) => SECTIONS.filter((s) => !s.needs || shown?.[s.needs]);
// The pages at the bottom of the menu (the account entry carries the viewer's name).
export const PAGES = [...SECTIONS, { id: 'account', name: 'Account', Icon: UserIcon }, { id: 'settings', name: 'Settings', Icon: SettingsIcon }];

// The menu, as on the Android TV app: a slim rail of icons that opens over the page (with the names) while the pointer or
// the keyboard is on it. Logo on top, the pages in the middle, Account and Settings at the bottom. On phones it is a tab
// bar along the bottom (Account and Settings are in the top bar there).
export default function NavRail({ section, onSection, shown, live, user }) {
  const item = (id, name, Icon) => (
    <button key={id} type="button" className={'nav__item' + (section === id ? ' is-on' : '')} onClick={() => onSection(id)}
      aria-current={section === id ? 'page' : undefined} aria-label={name}>
      <span className="nav__icon"><Icon size={22} />{live?.[id] && <span className={'nav__live' + (live[id].warn ? ' is-warn' : '')} aria-label={live[id].text} title={live[id].text} />}</span>
      <span className="nav__label" translate={id === 'account' ? 'no' : undefined}>{name}</span>
    </button>
  );
  return (
    <nav className="nav" aria-label="Main">
      <div className="nav__panel">
        <div className="nav__brand">
          <LogoMark size={36} />
          <span className="nav__name">Receivarr</span>
        </div>
        {config.debug && <span className="nav__debug" title="Debug mode is on (DEBUG=true in .env)">DEBUG</span>}
        <div className="nav__items">
          {sectionsShown(shown).map((s) => item(s.id, s.name, s.Icon))}
        </div>
        <div className="nav__foot">
          {config.source !== 'm3u' && item('account', user, UserIcon)}
          {item('settings', 'Settings', SettingsIcon)}
        </div>
      </div>
    </nav>
  );
}
