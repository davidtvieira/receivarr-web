import Button from '../../components/ui/Button.jsx';
import { Compass } from '../../components/ui/Icons.jsx';
import { useMemo, useState } from 'react';
import ProgCard from '../../components/cards/ProgCard.jsx';
import Rail from '../../components/cards/Rail.jsx';
import ChannelLogo from '../../components/ChannelLogo.jsx';
import ProgImage from '../../components/ProgImage.jsx';
import { fmt } from '../../lib/format.js';
import { onNow, isFiller } from '../../lib/programmes.js';
import { nameHue, useLogoHue } from '../../lib/logoHue.js';
import { isDebug } from '../player/hooks/useDebugStats.js';
import { Skeleton } from '../../components/ui/Loading.jsx';
import { pickHero } from './pickHero.js';
import './Home.css';

const ROW = 50, DAY_MS = 24 * 60 * 60000;

/**
 * The start page. Top: a big picture across the whole width with the programme on now this user most likely wants to watch
 * (pickHero.js), Watch and More info under its title; the first row rises over its faded bottom. Under it, rows:
 * On now and Coming up today, ranked like the Android TV app (favourite categories and channels, no points).
 */
// "Today", "Yesterday", or the weekday and date, for when the last programme watched was on.
function dayLabel(t, now) {
  const d0 = (x) => { const d = new Date(x); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const days = Math.round((d0(now) - d0(t)) / 864e5);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days === -1) return 'Tomorrow';
  return new Date(t).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
}

export default function Home({ cred, channels, byId, progsFor, favs, recentIds, lastWatched, now, playingId, onPick, onInfo, onSection, watchCounts, favCats }) {
  // The big card: the channel under the pointer in Recently watched ("Watch"), else the last one watched.
  const minute = Math.floor(now / 60000);
  const [hoveredCard, setHoveredCard] = useState(null);   // { c, p }: a programme card under the pointer shows that programme
  // Not hovering: the programme this user most likely wants to watch now (pickHero.js scores every programme on now).
  // The categories the user chose as favourites (CategoryPicker), in order (the first weighs 5, then 4, 3, 2, the rest 1): they lead the big card, On now and Coming up today.
  const likes = useMemo(() => new Map((favCats || []).map((k, i) => [k, Math.max(1, 5 - i)])), [favCats]);
  // Both rows ranked as on the Android TV app, no points: favourite categories first (on favourite channels, then on any;
  // within each, only-favourite programmes before mixed ones), then the rest of the favourite channels, then everything
  // else. On now keeps channel order inside each group; Coming up today, the soonest first.
  const favCatSet = useMemo(() => new Set((favCats || []).map((k) => k.toLowerCase())), [favCats]);
  const tier = (c, p) => {
    const cats = (p.categories || []).map((k) => k.toLowerCase());
    const hits = cats.filter((k) => favCatSet.has(k)).length;
    if (!hits) return favs.has(c.id) ? 4 : 5;
    return (favs.has(c.id) ? 0 : 2) + (hits === cats.length ? 0 : 1);
  };
  // The programme's highest-placed favourite category (the first one picked leads), after all of them when it has none.
  const rank = (p) => {
    const order = (favCats || []).map((k) => k.toLowerCase());
    return Math.min(order.length, ...(p.categories || []).map((k) => order.indexOf(k.toLowerCase())).filter((i) => i >= 0));
  };
  const live = useMemo(() => channels.map((c, i) => ({ c, i, p: onNow(progsFor(c.id), now) })).filter((x) => x.p && !isFiller(x.p))
    .map((x) => ({ ...x, t: tier(x.c, x.p) })).sort((a, b) => rank(a.p) - rank(b.p) || a.t - b.t || a.i - b.i),
  [channels, progsFor, minute, favs, favCatSet]);   // eslint-disable-line react-hooks/exhaustive-deps
  // The 10 channels this user opens most (shown in the debug panel).
  const top = useMemo(() => new Set(Object.entries(watchCounts || {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([id]) => id)), [watchCounts]);

  // Coming up today: programmes starting in the next 24 h on any channel, in the same groups, soonest first.
  const today = useMemo(() => channels.flatMap((c, i) => progsFor(c.id)
    .filter((p) => p.s > now && p.s - now <= DAY_MS && !isFiller(p)).map((p) => ({ c, i, p, t: tier(c, p) })))
    .sort((a, b) => rank(a.p) - rank(b.p) || a.t - b.t || a.p.s - b.p.s || a.i - b.i).slice(0, ROW),
  [channels, progsFor, minute, favs, favCatSet]);   // eslint-disable-line react-hooks/exhaustive-deps

  const idle = !hoveredCard;
  const pick = useMemo(() => (idle ? pickHero({ channels, byId, progsFor, now, favs, recentIds, watchCounts, likes, lastWatched }) : null),
    [idle, channels, byId, progsFor, now, favs, recentIds, watchCounts, likes, lastWatched]);
  // The big card: the card under the pointer, else the first of On now (as on the TV app), else pickHero's pick.
  const first = live[0] || null;
  const last = hoveredCard?.c || first?.c || pick?.channel || null;   // nothing to pick: the Welcome card
  const lastProg = hoveredCard ? hoveredCard.p : first ? first.p : pick?.prog || null;
  // The description under the time, without the season / episode line some EPGs start it with (as in the programme dialog).
  const heroText = (lastProg?.description || '').trim().replace(/^S\d+\s*(E\d+)?(\s*[—–-][^\n]*)?[ \t]*(\n|$)/i, '').trim();
  const lastLive = !!lastProg && lastProg.s <= now && now < lastProg.e;
  const lastHue = useLogoHue(last?.icon);
  const [heroImg, setHeroImg] = useState('none');

  const card = ({ c, p }) => (
    <ProgCard key={c.id + ':' + p.s} channel={c} prog={p} now={now}
      onClick={() => (p.s <= now ? onPick(c) : onInfo(c, p, false))} onInfo={p.s <= now ? () => onInfo(c, p, false) : undefined}
      onHover={(on) => setHoveredCard((h) => (on ? { c, p } : h && h.c === c && h.p === p ? null : h))} />
  );

  return (
    <div className="home">
      <section className="home__top">
        <div className={'hero' + (last && (heroImg === 'loading' || heroImg === 'ready') ? ' has-image' : '') + (heroImg === 'ready' ? ' is-ready' : '')}
          style={last ? { '--tint': lastHue ?? nameHue(last.name) } : undefined}>
          {last ? (
            <div className="hero__inner" key={last.id}>
              <ProgImage src={lastProg?.image} className="hero__bg" onState={setHeroImg} />
              <div className="hero__mark" aria-hidden="true"><ChannelLogo channel={last} /></div>
              <div className="hero__text">
                <span className="hero__chan"><span className="hero__chanlogo"><ChannelLogo channel={last} /></span>{last.name}</span>
                <h1 className="hero__title" title={lastProg?.title || last.name}>{lastProg?.title || last.name}</h1>
                {!lastProg && <span className="hero__time" />}
                {lastProg && !lastLive && (
                  <span className="hero__time"><span>{`${dayLabel(lastProg.s, now)} · ${fmt(lastProg.s)} – ${fmt(lastProg.e)}`}</span></span>
                )}
                {lastProg && lastLive && (
                  <span className="hero__time">
                    <span>{fmt(lastProg.s)} – {fmt(lastProg.e)}</span>
                    <span className="hero__bar"><i style={{ width: Math.round(((now - lastProg.s) / (lastProg.e - lastProg.s)) * 100) + '%' }} /></span>
                    <span>{(() => { const m = Math.max(0, Math.ceil((lastProg.e - now) / 60000)); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min left` : `${m} min left`; })()}</span>
                  </span>
                )}
                <p className="hero__desc">{heroText}</p>
              </div>
            </div>
          ) : (
            <div className="hero__text">
              <span className="hero__kicker">Welcome</span>
              <h1 className="hero__title">Pick a channel to start watching</h1>
              <span className="hero__meta">{channels.length ? `${channels.length} channels` : <Skeleton />}</span>
              <Button variant="action" onClick={() => onSection('explore')} icon={<Compass size={16} />}>Browse channels</Button>
            </div>
          )}
        </div>
      </section>

      <div className="home__rows">

      {live.length > 0 && (
        <Rail title="On now">
          {live.slice(0, ROW).map(card)}
        </Rail>
      )}
      {today.length > 0 && <Rail title="Coming up today">{today.map(card)}</Rail>}
      {isDebug() && (
        // Debug mode only: what the personal ordering is based on, and how Coming up today scored.
        <section className="rankdbg">
          <h2 className="rankdbg__h">Debug · your ranking</h2>
          <div className="rankdbg__cols">
            <div>
              <h3>Top channels <small>(opens; top 10 get +5)</small></h3>
              <ol>{Object.entries(watchCounts || {}).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([id, n]) => (
                <li key={id} className={top.has(id) ? 'is-top' : ''}>{byId.get(id)?.name || id}<b>{n}</b></li>))}</ol>
            </div>
            <div>
              <h3>Big card <small>(pickHero.js score)</small></h3>
              <p>{pick ? <>{pick.prog?.title || pick.channel.name} <small>{pick.channel.name}</small> <b>{pick.score}</b></> : 'none (Welcome)'}</p>
              <h3>Top categories <small>(programmes watched 2+ min; weight ×10)</small></h3>
              <ol>{Object.entries({}).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k, n]) => (
                <li key={k} className={likes.has(k) ? 'is-top' : ''}>{k}<b>{n}{likes.has(k) ? ` · w${likes.get(k)}` : ''}</b></li>))}</ol>
            </div>
            <div>
              <h3>Coming up today <small>(group, 0 = best)</small></h3>
              <ol>{today.slice(0, 10).map(({ c, p, t: w }) => (
                <li key={c.id + p.s}>{p.title} <small>{c.name} · {fmt(p.s)} · {(p.categories || []).join(', ') || 'no category'}</small><b>{w}</b></li>))}</ol>
            </div>
          </div>
        </section>
      )}
      </div>
    </div>
  );
}
