import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Copy, Plus, QrCode, Lock, Download, Settings, Activity, Palette } from 'lucide-react';
import QRCode from 'react-qr-code';
import { DEMO_ID, apiFor, getToken, saveToken, forgetToken } from './api';
import { PLATFORMS, formatHandle, exportText } from './platforms';
import { PRESETS, loadTheme, saveTheme, themeColors } from './theme';
import { Avatar, ErrorBox, Footer, INPUT, Modal, PRIMARY, Page, ProfileForm, QUIET, describeError } from './ui';
import { t } from './i18n';

const REFRESH_MS = 5000;
const PANEL = 'max-w-4xl mx-auto p-4 mt-4 bg-white border border-gray-200 rounded-xl shadow-sm text-gray-800 dark:bg-gray-800 dark:border-gray-700 dark:text-gray-100';

const timeAgo = (iso) => {
  const minutes = Math.floor((Date.now() - new Date(iso)) / 60000);
  if (minutes < 1) return t('justNow');
  return minutes < 60 ? t('minutesAgo', { n: minutes }) : t('hoursAgo', { n: Math.floor(minutes / 60) });
};

// Loads the train and keeps it fresh while the tab is visible.
const useTrain = (id) => {
  const [state, setState] = useState({ status: 'loading' });
  const latest = useRef({ number: 0 }).current;
  const refresh = useCallback(async () => {
    const request = ++latest.number;
    try {
      const train = await apiFor(id).get(id, getToken(id));
      if (request === latest.number) setState(train ? { status: 'ready', train } : { status: 'missing' });
    } catch (error) {
      // Keep showing the last good copy if a later refresh fails.
      if (request === latest.number) setState((old) => (old.train ? { ...old, stale: true } : { status: 'failed', error }));
    }
  }, [id, latest]);

  useEffect(() => {
    setState({ status: 'loading' });
    refresh();
    const tick = () => { if (document.visibilityState === 'visible') refresh(); };
    const timer = setInterval(tick, REFRESH_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      latest.number++; // ignore anything still in flight
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [refresh, latest]);
  return [state, refresh];
};

const CopyButton = ({ text, label, className }) => {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { window.prompt(label, text()); }
  };
  return <button type="button" onClick={copy} className={`flex items-center justify-center gap-2 ${className}`}><Copy size={16} />{copied ? t('copied') : label}</button>;
};

const Handle = ({ platform, value, color }) => {
  const [copied, setCopied] = useState(false);
  const href = platform.link(value);
  const text = formatHandle(platform.id, value);
  const props = { className: 'truncate hover:underline text-left', style: { color } };
  if (href) return <a href={href} target="_blank" rel="noopener noreferrer" {...props}>{text}</a>;
  const copy = () => navigator.clipboard.writeText(value).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); });
  return <button type="button" onClick={copy} title={t('copy')} {...props}>{copied ? t('copied') : text}</button>;
};

const PersonCard = ({ person, isMe, colors, onEdit, onLeave }) => (
  <article className="rounded-xl shadow-md p-4" style={{ backgroundColor: colors.card, color: colors.text }}>
    <div className="flex items-center mb-3">
      <Avatar key={person.avatar} name={person.name} src={person.avatar} />
      <div className="min-w-0">
        <h3 className="font-semibold truncate">{person.name}</h3>
        <div className="flex gap-1 text-xs">
          {person.is_host && <span className="px-2 py-0.5 rounded-full border" style={{ color: colors.accent, borderColor: colors.accent }}>{t('host')}</span>}
          {isMe && <span className="px-2 py-0.5 rounded-full border" style={{ borderColor: colors.text }}>{t('you')}</span>}
        </div>
      </div>
    </div>
    <dl className="space-y-1 text-sm">
      {PLATFORMS.filter((p) => person[p.id]).map((p) => (
        <div key={p.id} className="flex">
          <dt className="w-20 shrink-0 font-medium opacity-80">{p.label.split(' ')[0]}</dt>
          <dd className="min-w-0 flex"><Handle platform={p} value={person[p.id]} color={colors.accent} /></dd>
        </div>
      ))}
    </dl>
    {person.bio && <p className="text-sm mt-3 opacity-80 break-words">{person.bio}</p>}
    {isMe && (
      <div className="flex gap-4 mt-3 text-sm font-medium">
        <button type="button" onClick={onEdit} className="hover:underline" style={{ color: colors.accent }}>{t('edit')}</button>
        {!person.is_host && <button type="button" onClick={onLeave} className="hover:underline" style={{ color: colors.accent }}>{t('leave')}</button>}
      </div>
    )}
  </article>
);

const ExportPanel = ({ train }) => {
  const [selected, setSelected] = useState(() => Object.fromEntries(PLATFORMS.map((p) => [p.id, true])));
  const setAll = (value) => setSelected(Object.fromEntries(PLATFORMS.map((p) => [p.id, value])));
  const text = () => exportText(train, selected);
  const download = () => {
    const url = URL.createObjectURL(new Blob([text()], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `followtrain-${train.id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <section className={PANEL} aria-label={t('exportTitle')}>
      <h2 className="text-lg font-bold mb-3">{t('exportTitle')}</h2>
      <div className="flex flex-wrap items-center gap-3 mb-2">
        <h3 className="font-medium">{t('exportPlatforms')}</h3>
        <button type="button" onClick={() => setAll(true)} className="text-sm underline">{t('selectAll')}</button>
        <button type="button" onClick={() => setAll(false)} className="text-sm underline">{t('clearAll')}</button>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
        {PLATFORMS.map((p) => (
          <label key={p.id} className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={selected[p.id]} onChange={() => setSelected({ ...selected, [p.id]: !selected[p.id] })} />{p.label}
          </label>
        ))}
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        <CopyButton text={text} label={t('exportCopy')} className={`px-4 py-3 ${PRIMARY}`} />
        <button type="button" onClick={download} className={`flex items-center justify-center gap-2 px-4 py-3 ${QUIET}`}><Download size={16} />{t('exportDownload')}</button>
      </div>
    </section>
  );
};

const ActivityPanel = ({ activities }) => (
  <section className={PANEL} aria-label={t('activity')}>
    <h2 className="text-lg font-bold mb-3">{t('activity')}</h2>
    {!activities.length && <p>{t('noActivity')}</p>}
    <ul className="divide-y divide-gray-200 max-h-80 overflow-y-auto dark:divide-gray-700">
      {activities.map((a) => (
        <li key={a.id} className="py-2 flex justify-between gap-3 text-sm">
          <span className="min-w-0 break-words">{t(`act_${a.type}`, { name: a.name || '?' })}</span>
          <span className="shrink-0 text-gray-600 dark:text-gray-400">{timeAgo(a.at)}</span>
        </li>
      ))}
    </ul>
  </section>
);

const ThemePanel = ({ theme, setTheme, dark }) => {
  const colors = themeColors(theme, dark);
  return (
    <section className={PANEL} aria-label={t('theme')}>
      <h2 className="text-lg font-bold mb-3">{t('theme')}</h2>
      <h3 className="font-medium mb-2">{t('themePresets')}</h3>
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-3 mb-4">
        {PRESETS.map((preset, index) => {
          const c = preset[dark ? 'dark' : 'light'];
          return (
            <button key={preset.name} type="button" onClick={() => setTheme({ preset: index, custom: {} })} aria-pressed={theme.preset === index}
              className={`p-2 rounded-lg border-2 text-sm ${theme.preset === index ? 'border-purple-500' : 'border-gray-300 dark:border-gray-600'}`} style={{ backgroundColor: c.card, color: c.text }}>
              <span className="block w-6 h-6 rounded-full mx-auto mb-1" style={{ background: `linear-gradient(135deg, ${c.primary}, ${c.secondary})` }} />
              {preset.name}
            </button>
          );
        })}
      </div>
      <h3 className="font-medium mb-2">{t('customColors')}</h3>
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-3">
        {['primary', 'secondary', 'accent', 'text', 'card'].map((key) => (
          <label key={key} className="text-sm">{t(key)}
            <input type="color" value={colors[key]} onChange={(e) => setTheme({ ...theme, custom: { ...theme.custom, [key]: e.target.value } })} className="block w-full h-10 rounded border border-gray-300 cursor-pointer" />
          </label>
        ))}
      </div>
    </section>
  );
};

const HostPanel = ({ train, act, onEnded }) => {
  const [name, setName] = useState('');
  const rename = (e) => {
    e.preventDefault();
    if (name.trim()) act((api, id, token) => api.rename(id, token, name.trim())).then((ok) => ok && setName(''));
  };
  const end = async () => {
    if (window.confirm(t('confirmEnd')) && await act((api, id, token) => api.end(id, token), true)) onEnded();
  };
  const guests = train.participants.filter((p) => !p.is_host);
  return (
    <section className={PANEL} aria-label={t('hostPanel')}>
      <h2 className="text-lg font-bold mb-1">{t('hostPanel')}</h2>
      <p className="text-sm mb-3">{t(train.locked ? 'lockedStatus' : 'unlockedStatus')}</p>
      <div className="flex flex-wrap gap-2 mb-5">
        <button type="button" onClick={() => act((api, id, token) => api.setLocked(id, token, !train.locked))} className={`px-4 py-2 ${PRIMARY}`}>{t(train.locked ? 'unlockTrain' : 'lockTrain')}</button>
        <button type="button" disabled={!guests.length} onClick={() => window.confirm(t('confirmClear')) && act((api, id, token) => api.clear(id, token))} className={`px-4 py-2 disabled:opacity-50 ${QUIET}`}>{t('clearTrain')}</button>
        <button type="button" onClick={end} className="px-4 py-2 bg-red-700 text-white rounded-lg font-medium hover:bg-red-800">{t('endTrain')}</button>
      </div>
      <div className="grid md:grid-cols-2 gap-5">
        <form onSubmit={rename}>
          <label htmlFor="rename" className="font-medium block mb-1">{t('renameTrain')}</label>
          <div className="flex gap-2">
            <input id="rename" className={INPUT} value={name} onChange={(e) => setName(e.target.value)} placeholder={train.name} maxLength="50" />
            <button type="submit" className={`px-4 py-2 ${QUIET}`}>{t('rename')}</button>
          </div>
        </form>
        {train.id !== DEMO_ID && (
          <div>
            <h3 className="font-medium mb-1">{t('hostLink')}</h3>
            <p className="text-sm mb-2">{t('hostLinkText')}</p>
            <CopyButton text={() => `${shareLink(train.id)}#host=${getToken(train.id)}`} label={t('hostLink')} className={`px-4 py-2 ${QUIET}`} />
          </div>
        )}
      </div>
      <ul className="mt-5 divide-y divide-gray-200 max-h-60 overflow-y-auto dark:divide-gray-700">
        {guests.map((p) => (
          <li key={p.id} className="py-2 flex justify-between gap-3">
            <span className="truncate">{p.name}</span>
            <button type="button" onClick={() => window.confirm(t('confirmKick', { name: p.name })) && act((api, id, token) => api.remove(id, token, p.id))} className="text-sm font-medium text-red-700 hover:underline dark:text-red-300">{t('kick')}</button>
          </li>
        ))}
      </ul>
    </section>
  );
};

const shareLink = (id) => `${window.location.origin}/?train=${id}`;

const TrainPage = ({ id, dark, onHome }) => {
  const [{ status, train, stale, error: loadError }, refresh] = useTrain(id);
  const [panel, setPanel] = useState(null);
  const [modal, setModal] = useState(null);
  const [error, setError] = useState('');
  const [theme, setThemeState] = useState(loadTheme);
  const setTheme = (next) => { setThemeState(next); saveTheme(next); };

  // Runs one change against the server, then reloads. Resolves to true if it worked.
  const act = async (change, last) => {
    setError('');
    try {
      await change(apiFor(id), id, getToken(id));
      if (!last) await refresh();
      return true;
    } catch (err) {
      setError(describeError(err));
      refresh();
      return false;
    }
  };

  if (!train) {
    return (
      <Page>
        <div className="text-center">
          {status === 'loading' ? <p>{t('loading')}</p> : (
            <>
              <h1 className="text-2xl font-bold mb-2">{t('notFoundTitle')}</h1>
              {status === 'missing' ? <p className="mb-6">{t('notFoundText')}</p> : <ErrorBox>{describeError(loadError)}</ErrorBox>}
              <button type="button" onClick={onHome} className={`px-6 py-3 ${PRIMARY}`}>{t('home')}</button>
            </>
          )}
          <Footer />
        </div>
      </Page>
    );
  }

  const colors = themeColors(theme, dark);
  const isDemo = id === DEMO_ID;
  const me = train.participants.find((p) => p.id === train.me?.id);
  const isHost = Boolean(train.me?.is_host);
  const canJoin = (!me || isDemo) && !train.locked;
  const hoursLeft = Math.max(1, Math.round((new Date(train.expires_at) - Date.now()) / 3600000));
  const ended = () => { forgetToken(id); onHome(); };

  const join = async (profile) => {
    const { token } = await apiFor(id).join(id, profile);
    saveToken(id, token);
    await refresh();
    setModal(null);
  };
  const edit = async (profile) => {
    await apiFor(id).update(id, getToken(id), profile);
    await refresh();
    setModal(null);
  };
  const leave = async () => {
    if (window.confirm(t('confirmLeave')) && await act((api, trainId, token) => api.remove(trainId, token, me.id))) forgetToken(id);
  };

  const tab = (key, label, Icon) => (
    <button type="button" onClick={() => setPanel(panel === key ? null : key)} aria-expanded={panel === key}
      className={`flex items-center gap-2 px-3 py-2 text-sm ${QUIET} ${panel === key ? 'ring-2 ring-purple-500' : ''}`}><Icon size={16} />{label}</button>
  );

  return (
    <div className="min-h-screen" style={{ background: `linear-gradient(180deg, ${colors.primary}, ${colors.secondary})` }}>
      {isDemo && <p className="bg-blue-50 text-blue-900 text-center text-sm font-medium py-3 px-16 dark:bg-blue-950 dark:text-blue-100">{t('demoNotice')}</p>}
      <header className="shadow-md p-4 pl-16 pr-16 xl:px-4" style={{ backgroundColor: colors.card, color: colors.text }}>
        <div className="max-w-4xl mx-auto flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl font-bold break-words">
              {train.name} {train.locked && <Lock size={16} className="inline" aria-label={t('locked')} />}
            </h1>
            <p className="text-sm opacity-80">
              {t(train.participants.length === 1 ? 'participant' : 'participants', { n: train.participants.length })} · {t('expiresIn', { h: hoursLeft })}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setModal('qr')} className={`flex items-center gap-2 px-3 py-2 text-sm ${PRIMARY}`}><QrCode size={16} />{t('qrCode')}</button>
            <CopyButton text={() => shareLink(id)} label={t('copyLink')} className={`px-3 py-2 text-sm ${PRIMARY}`} />
            {isHost && tab('host', t('hostPanel'), Settings)}
            {tab('export', t('exportTitle'), Download)}
            {tab('activity', t('activity'), Activity)}
            {tab('theme', t('theme'), Palette)}
          </div>
        </div>
      </header>

      <main className="px-4">
        {(error || stale) && <div className="max-w-4xl mx-auto mt-4"><ErrorBox>{error || t('offline')}</ErrorBox></div>}
        {panel === 'host' && isHost && <HostPanel train={train} act={act} onEnded={ended} />}
        {panel === 'export' && <ExportPanel train={train} />}
        {panel === 'activity' && <ActivityPanel activities={train.activities} />}
        {panel === 'theme' && <ThemePanel theme={theme} setTheme={setTheme} dark={dark} />}

        <div className="max-w-4xl mx-auto py-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          {train.participants.map((p) => (
            <PersonCard key={p.id} person={p} isMe={p.id === me?.id} colors={colors} onEdit={() => setModal('edit')} onLeave={leave} />
          ))}
          {canJoin && (
            <button type="button" onClick={() => setModal('join')} style={{ backgroundColor: colors.card, color: colors.text, minHeight: 160 }}
              className="border-2 border-dashed border-gray-400 rounded-xl shadow-md flex flex-col items-center justify-center hover:border-purple-500 transition-colors font-medium">
              <Plus className="h-8 w-8 mb-2" />{t('joinTrain')}
            </button>
          )}
          {!me && train.locked && <p className="rounded-xl p-4 flex items-center justify-center text-center" style={{ backgroundColor: colors.card, color: colors.text }}>{t('err_TRAIN_LOCKED')}</p>}
        </div>
      </main>
      <Footer light />

      {modal === 'join' && <Modal title={t('joinTrain')}><ProfileForm submitLabel={t('joinTrain')} onSubmit={join} onCancel={() => setModal(null)} /></Modal>}
      {modal === 'edit' && me && <Modal title={t('edit')}><ProfileForm initial={me} submitLabel={t('save')} onSubmit={edit} onCancel={() => setModal(null)} /></Modal>}
      {modal === 'qr' && (
        <Modal title={t('qrTitle')}>
          <div className="text-center">
            <p className="mb-4">{t('qrText')}</p>
            <div className="bg-white p-4 rounded-xl inline-block border border-gray-200"><QRCode value={shareLink(id)} size={220} level="M" /></div>
            <p className="mt-4 font-medium">{t('trainId')}: <span className="font-mono tracking-widest">{id}</span></p>
            <p className="text-sm mb-6 break-all">{shareLink(id)}</p>
            <div className="flex gap-3">
              <CopyButton text={() => shareLink(id)} label={t('copyLink')} className={`flex-1 py-3 ${PRIMARY}`} />
              <button type="button" onClick={() => setModal(null)} className={`flex-1 py-3 ${QUIET}`}>{t('close')}</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};

export default TrainPage;
