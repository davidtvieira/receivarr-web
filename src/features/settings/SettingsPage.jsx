import { Check, Close, InfoIcon, KeyboardIcon, RefreshIcon, StarFilled, Trash } from '../../components/ui/Icons.jsx';
import { useMemo, useState } from 'react';
import Button, { CancelButton } from '../../components/ui/Button.jsx';
import Switch from '../../components/ui/Switch.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { ACCENTS, applyAccent, savedAccent } from '../../lib/themes.js';
import { LS } from '../../lib/storage.js';
import { lang, langChoice } from '../../lib/i18n.js';
import { guideCategories, unusedCategories } from '../../lib/categories.js';
import { notify } from '../../lib/notify.js';
import { config, modeName } from '../../lib/config.js';
import './Pages.css';
import ListCard from './ListCard.jsx';
import { Choice, Section, Setting } from './parts.jsx';
import ParentalSettings from '../parental/ParentalSettings.jsx';
import { pushProfile, refreshCompanion } from '../../lib/profile.js';
import { AGENTS, applyAgent } from '../../lib/agent.js';
import { LOCAL_REWIND, REFRESH_HOURS, REWIND_STEPS, setPref, stepLabel, usePref } from '../../lib/prefs.js';

// Settings, in the same groups and order as in the Android apps. Each choice is kept in this browser; some also follow the viewer (src/lib/profile.js).
export default function SettingsPage({ cred, onSignOut, theme, onClearRecents, onKeys, onAbout, onNews, channels, progsFor, favCats, onFavCats, fetched, onRefresh }) {
  // Choices wait here for Save; leaving the page drops them.
  const [draft, setDraft] = useState({});
  const saved = {
    theme: theme.mode, accent: savedAccent(), lang: langChoice(),
    rewindStep: usePref('rewindStep'), refreshHours: usePref('refreshHours'), localRewind: usePref('localRewind'),
    stretch: usePref('stretch'), animations: usePref('animations'),
    agent: usePref('agent'), agentCustom: usePref('agentCustom'),
  };
  const { accent, rewindStep, refreshHours, localRewind, stretch, animations, agent, agentCustom, theme: mode, lang: language } = { ...saved, ...draft };
  const pick = (key) => (value) => setDraft(({ [key]: _, ...rest }) => (value === saved[key] ? rest : { ...rest, [key]: value }));
  const dirty = Object.keys(draft).length > 0;
  const save = () => {
    if ('theme' in draft) theme.set(draft.theme);
    if ('accent' in draft) { LS.set('accent', draft.accent); applyAccent(draft.accent); }
    for (const key of ['rewindStep', 'refreshHours', 'localRewind', 'stretch', 'animations', 'agent', 'agentCustom']) if (key in draft) setPref(key, draft[key]);
    if ('agent' in draft || 'agentCustom' in draft) applyAgent();
    pushProfile();
    if ('lang' in draft) { LS.set('lang', draft.lang); location.reload(); }   // sent to the companion once the page is back
    setDraft({});
    notify('Settings saved');
  };
  // With the companion the history is the same on every device, and so is clearing it.
  const clears = config.companion === 'none' ? 'Forget recently watched channels in this browser.' : 'Forget recently watched channels on all your devices.';
  const [clearing, setClearing] = useState(false);   // Clear history asks first
  const unused = useMemo(() => unusedCategories(favCats, guideCategories(channels, progsFor)), [favCats, channels, progsFor, fetched]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [tidying, setTidying] = useState(false);   // so does Clear unused
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => { setRefreshing(true); refreshCompanion(cred); const updated = await onRefresh(); setRefreshing(false); if (updated) notify('Guide updated'); };
  return (
    <div className="spage">
      {config.source === 'm3u' && <ListCard cred={cred} onSignOut={onSignOut} />}
      <Section title="Server">
        <Setting name="In use"><span className="srow__value">{config.companion === 'down' ? 'Companion not answering' : modeName()}</span></Setting>
        <Setting name="Server deinterlacing" note={config.serverDeint ? "Every channel, one shared ffmpeg per channel" : undefined}><span className="srow__value">{config.serverDeint ? "On" : "Off"}</span></Setting>
      </Section>
      <Section title="Look">
        <Setting name="Theme" note="Dark or light, or whatever this device uses">
          <Choice value={mode} onPick={pick('theme')} options={[['system', 'System'], ['dark', 'Dark'], ['light', 'Light']]} />
        </Setting>
        <Setting name="Accent colour" note="Colour of selected items and highlights.">
          <Choice value={accent} onPick={pick('accent')} options={ACCENTS.map((a) => [a.id, lang === 'pt' && a.pt ? a.pt : a.name, true])} />
        </Setting>
        <Setting name="Language" note="Automatic follows the browser's own language.">
          <Choice value={language} onPick={pick('lang')} options={[['auto', 'Automatic'], ['en', 'English'], ['pt', 'Português']]} />
        </Setting>
        {config.thumbnailStretch && (
          <Setting name="Stretch programme pictures" note="Puts squeezed guide pictures back to widescreen. Off shows them as they come.">
            <Switch on={stretch} onChange={pick('stretch')} label="Stretch programme pictures" />
          </Setting>
        )}
        <Setting name="Animations" note="Fades, slides and hover effects. Turn off on slower devices: everything changes at once.">
          <Switch on={animations} onChange={pick('animations')} label="Animations" />
        </Setting>
      </Section>
      <Section title="Channels and guide">
        {config.source === 'm3u' && (
          <Setting name="Refresh channels and guide" note="How often to fetch them.">
            <Choice value={refreshHours} onPick={pick('refreshHours')} options={REFRESH_HOURS.map((v) => [v, v ? v + 'h' : `Server default (${config.epg.ttlHours}h)`])} />
          </Setting>
        )}
        <Setting name="Guide" note={fetched ? `Guide updated on ${new Date(fetched).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}.` : 'Not fetched yet.'}>
          <Button variant="action" onClick={refresh} loading={refreshing} icon={<RefreshIcon size={16} />}>Refresh now</Button>
        </Setting>
      </Section>
      <Section title="Player">
        {(config.catchup || !!localRewind) && (
          <Setting name="Rewind / forward step" note={'How far the player’s buttons and Left / Right jump.'}>
            <Choice value={rewindStep} onPick={pick('rewindStep')} options={REWIND_STEPS.map((v) => [v, stepLabel(v)])} />
          </Setting>
        )}
        <Setting name="Local rewind" note="Keeps the last minutes of live TV in this browser, to go back on any channel. At high bitrates it holds less.">
          <Choice value={localRewind} onPick={pick('localRewind')} options={LOCAL_REWIND.map((v) => [v, v ? v / 60 + ' min' : 'Off'])} />
        </Setting>
        {config.agent && (
          <Setting name="User agent" note="Who the app says it is to servers. Change it only if a provider refuses it.">
            <Choice value={agent} onPick={pick('agent')} options={AGENTS} />
            {agent === 'custom' && <input className="sinput" value={agentCustom} onChange={(e) => pick('agentCustom')(e.target.value)} aria-label="User agent" maxLength={300} autoCapitalize="none" spellCheck="false" translate="no" />}
          </Setting>
        )}
      </Section>
      <ParentalSettings channels={channels} />
      <Section title="Personalisation">
        <Setting name="Watch history" note={clears}>
          <Button variant="danger" onClick={() => setClearing(true)} icon={<Trash size={16} />}>Clear history</Button>
        </Setting>
        <Setting name="Unused categories" note={unused.length ? 'Favourite categories that are not in the guide now: ' + unused.length : 'All your favourite categories are in the guide.'}>
          <Button variant="danger" disabled={!unused.length} onClick={() => setTidying(true)} icon={<Trash size={16} />}>Clear unused</Button>
        </Setting>
      </Section>
      <Section title="Help">
        <Setting name="Keyboard shortcuts" note="Or press ? anywhere"><Button variant="action" onClick={onKeys} icon={<KeyboardIcon size={16} />}>Show</Button></Setting>
        <Setting name="What’s new" note="What changed in this version"><Button variant="action" onClick={onNews} icon={<StarFilled size={16} />}>Show</Button></Setting>
        <Setting name="About" note="Version and the disclaimer"><Button variant="action" onClick={onAbout} icon={<InfoIcon size={16} />}>About</Button></Setting>
      </Section>
      {clearing && (
        <Modal title="Clear history" onClose={() => setClearing(false)}>
          <p>{clears}</p>
          <div className="sactions"><CancelButton onClick={() => setClearing(false)} /><Button variant="danger" onClick={() => { setClearing(false); onClearRecents(); notify('History cleared'); }} icon={<Trash size={16} />}>Clear history</Button></div>
        </Modal>
      )}
      {tidying && (
        <Modal title="Clear unused categories" onClose={() => setTidying(false)}>
          <p>These leave your favourites. The others stay as they are.</p>
          <p translate="no">{unused.join(', ')}</p>
          <div className="sactions"><CancelButton onClick={() => setTidying(false)} /><Button variant="danger" onClick={() => { setTidying(false); onFavCats(favCats.filter((k) => !unused.includes(k))); notify('Unused categories cleared'); }} icon={<Trash size={16} />}>Clear unused</Button></div>
        </Modal>
      )}
      {dirty && (
        <div className="savebar" role="region" aria-label="Unsaved changes">
          <span className="savebar__text">Unsaved changes</span>
          <Button variant="cancel" onClick={() => setDraft({})} icon={<Close size={16} />}>Discard</Button>
          <Button variant="action" onClick={save} icon={<Check size={16} />}>Save</Button>
        </div>
      )}
    </div>
  );
}
