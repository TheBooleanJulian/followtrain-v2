// Small shared pieces: footer, avatar, form fields, modal.
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PLATFORMS, platformById, readHandles, normaliseHandle, avatarUrl, bestAvatar, isAutoAvatar } from './platforms';
import { t } from './i18n';
import { version } from '../package.json';

// Workers Builds passes the commit SHA via wrangler build.command; absent locally.
const BUILD_HASH = (process.env.REACT_APP_BUILD_HASH || '').slice(0, 7);
export const VERSION_LABEL = `v${version}${BUILD_HASH ? ` (${BUILD_HASH})` : ''}`;

export const INPUT = 'w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 bg-white text-gray-900 dark:bg-gray-700 dark:text-white dark:border-gray-600';
export const PRIMARY = 'bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-lg font-medium hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed';
export const QUIET = 'bg-gray-200 text-gray-800 rounded-lg font-medium hover:bg-gray-300 transition-colors dark:bg-gray-700 dark:text-white dark:hover:bg-gray-600';
const LABEL = 'block text-gray-700 text-sm font-medium mb-1 dark:text-gray-300';

export const Footer = ({ light }) => {
  const link = light ? 'underline' : 'text-purple-600 hover:underline dark:text-purple-400';
  return (
    <footer className={`mt-8 pt-6 text-center text-sm ${light ? 'text-white pb-8' : 'border-t border-gray-200 text-gray-600 dark:border-gray-700 dark:text-gray-400'}`}>
      <p className="mb-2">{t('notAffiliated')}</p>
      <p>
        <Link to="/terms" className={link}>{t('terms')}</Link>{' · '}
        <Link to="/privacy" className={link}>{t('privacy')}</Link>
      </p>
      <p className="mt-2">
        <a href="https://github.com/TheBooleanJulian/followtrain-v2" target="_blank" rel="noopener noreferrer" className={link}>{t('builtBy')}</a>
        {' · '}<span>{VERSION_LABEL}</span>
      </p>
    </footer>
  );
};

export const Page = ({ children, wide }) => (
  <div className="min-h-screen bg-gradient-to-br from-purple-500 via-pink-500 to-red-500 flex flex-col items-center justify-center p-4 pt-16 dark:from-gray-800 dark:via-gray-800 dark:to-gray-900">
    <main className={`bg-white rounded-2xl shadow-xl p-6 sm:p-8 w-full dark:bg-gray-800 dark:text-white ${wide ? 'max-w-4xl' : 'max-w-md'}`}>
      {children}
    </main>
  </div>
);

export const ErrorBox = ({ children }) => (children ? (
  <div role="alert" className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4 dark:bg-red-900 dark:border-red-700 dark:text-red-100">{children}</div>
) : null);

export const Modal = ({ title, children }) => (
  <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50" role="dialog" aria-modal="true" aria-label={title}>
    <div className="bg-white rounded-2xl shadow-xl p-6 max-w-md w-full max-h-[90vh] overflow-y-auto dark:bg-gray-800 dark:text-white">
      <h2 className="text-2xl font-bold mb-4 text-center">{title}</h2>
      {children}
    </div>
  </div>
);

const initials = (name) => name.trim().split(/\s+/).slice(0, 2).map((word) => [...word][0]).join('').toUpperCase();
const hue = (name) => [...name].reduce((sum, char) => (sum * 31 + char.codePointAt(0)) % 360, 7);

// Initials are drawn locally; the platform picture replaces them once it loads.
export const Avatar = ({ name, src }) => {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <span className="relative w-12 h-12 mr-3 shrink-0 rounded-full overflow-hidden flex items-center justify-center font-semibold text-white" style={{ backgroundColor: `hsl(${hue(name)} 55% 38%)` }} aria-hidden="true">
      {initials(name)}
      {src && !failed && <img src={src} alt="" referrerPolicy="no-referrer" onLoad={() => setLoaded(true)} onError={() => setFailed(true)} className={`absolute inset-0 w-full h-full object-cover ${loaded ? '' : 'opacity-0'}`} />}
    </span>
  );
};


// Quick selfie: capture/pick a photo, centre-crop square, downscale to
// 256x256 and JPEG-compress to a small data URL stored in avatar_url.
// 256px at quality 0.72 is typically 10-20KB (~13-27k base64 chars),
// inside the 40k-char cap the DB validator allows for data URLs.
const SELFIE_SIZE = 256;
const fileToSelfie = (file) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    URL.revokeObjectURL(url);
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = SELFIE_SIZE;
    canvas.height = SELFIE_SIZE;
    canvas.getContext('2d').drawImage(
      img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side,
      0, 0, SELFIE_SIZE, SELFIE_SIZE,
    );
    resolve(canvas.toDataURL('image/jpeg', 0.72));
  };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('INVALID_IMAGE')); };
  img.src = url;
});
const isSelfie = (src) => Boolean(src) && src.startsWith('data:image/');

const Field = ({ id, label, hint, children, ...props }) => (
  <div>
    <label className={LABEL} htmlFor={id}>{label}</label>
    {children || <input id={id} type="text" className={INPUT} autoComplete="off" {...props} />}
    {hint && <p className="text-xs text-gray-600 mt-1 dark:text-gray-400">{hint}</p>}
  </div>
);

const errorText = (error) => t(`err_${error.message}`, { platform: platformById[error.platform]?.label });
export const describeError = (error) => {
  const known = errorText(error);
  return known.startsWith('err_') ? t('err_NETWORK') : known;
};
const fail = (message, platform) => Object.assign(new Error(message), { platform });

// The one form behind "create", "join" and "edit". `onSubmit` receives a checked profile.
export const ProfileForm = ({ initial, withTrainName, submitLabel, onSubmit, onCancel }) => {
  const editing = Boolean(initial);
  const [form, setForm] = useState(initial || {});
  const [main, setMain] = useState('');
  const [mainHandle, setMainHandle] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // A selfie is a user-set picture: auto-pull never overwrites it.
  const [selfie, setSelfie] = useState(isSelfie(initial?.avatar) ? initial.avatar : '');
  const [selfieRemoved, setSelfieRemoved] = useState(false);
  const onSelfie = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try { setSelfie(await fileToSelfie(file)); setSelfieRemoved(false); setError(''); }
    catch { setError(t('err_INVALID_IMAGE')); }
  };
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  // Debounced avatar preview: resolves from the main handle (join) or the
  // first avatar-capable handle (edit), so people see the picture — or the
  // initials fallback — before saving.
  const previewHandles = editing ? readHandles(form).handles : (main ? { [main]: normaliseHandle(main, mainHandle) } : {});
  const previewSrc = bestAvatar(previewHandles);
  const [debouncedSrc, setDebouncedSrc] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSrc(previewSrc), 600);
    return () => clearTimeout(timer);
  }, [previewSrc]);

  // Instagram has no public unauthenticated bio API, so instead of scraping:
  // one tap opens the profile to copy from, one tap pastes it in.
  const pasteBio = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setForm((f) => ({ ...f, bio: text.trim().slice(0, 100) }));
    } catch { /* clipboard denied: the textarea still accepts a manual paste */ }
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const trainName = (form.trainName || '').trim();
      if (withTrainName && !trainName) throw fail('INVALID_TRAIN_NAME');
      const name = (form.name || '').trim();
      if (!name) throw fail('INVALID_NAME');
      if (!editing && (!main || !normaliseHandle(main, mainHandle))) throw fail('HANDLE_REQUIRED');
      const { handles, invalid } = readHandles(editing ? form : { ...form, [main]: mainHandle });
      if (invalid) throw fail('INVALID_HANDLE', invalid);
      const profile = { ...handles, name, bio: (form.bio || '').trim() };
      if (selfie) profile.avatar = selfie;
      else if (!editing) profile.avatar = avatarUrl(main, handles[main]) || bestAvatar(handles);
      // On edit, refresh an auto-pulled (or missing/removed) avatar from
      // current handles; never overwrite a user-set picture. Always send
      // avatar explicitly: the RPC nulls avatar_url when the key is absent.
      else if (selfieRemoved || !initial.avatar || isAutoAvatar(initial.avatar)) profile.avatar = bestAvatar(handles);
      else profile.avatar = initial.avatar;
      await onSubmit(profile, trainName);
    } catch (err) {
      setError(describeError(err));
      setBusy(false);
    }
  };

  const links = PLATFORMS.filter((p) => p.id !== main).map((p) => (
    <Field key={p.id} id={`f-${p.id}`} label={p.label} value={form[p.id] || ''} onChange={set(p.id)} placeholder={p.placeholder || '@username'} maxLength="200" />
  ));

  return (
    <form onSubmit={submit} className="space-y-4 text-left">
      {withTrainName && <Field id="f-train" label={t('trainName')} value={form.trainName || ''} onChange={set('trainName')} placeholder={t('trainNameHint')} maxLength="50" required />}
      <Field id="f-name" label={t('displayName')} value={form.name || ''} onChange={set('name')} placeholder={t('displayNameHint')} maxLength="100" required />
      {editing ? links : (
        <>
          <Field id="f-main" label={t('mainPlatform')}>
            <select id="f-main" className={INPUT} value={main} onChange={(e) => setMain(e.target.value)} required>
              <option value="">{t('choosePlatform')}</option>
              {PLATFORMS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </Field>
          <Field id="f-handle" label={t('handle')} hint={t('mainPlatformHint')} value={mainHandle} onChange={(e) => setMainHandle(e.target.value)} placeholder={platformById[main]?.placeholder || '@username'} maxLength="200" required />
          <details className="border border-gray-200 rounded-lg px-3 py-2 dark:border-gray-600">
            <summary className="cursor-pointer text-sm font-medium text-gray-700 dark:text-gray-300">{t('moreLinks')}</summary>
            <div className="space-y-3 mt-3 pb-1">{links}</div>
          </details>
        </>
      )}
      <div className="flex items-center gap-3 text-sm text-gray-600 dark:text-gray-400">
        <Avatar key={selfie || debouncedSrc} name={form.name || '?'} src={selfie || debouncedSrc} />
        <div className="space-y-1">
          <p>{selfie ? t('selfieSet') : t('avatarPreview')}</p>
          <div className="flex gap-2">
            <label className={`px-3 py-1.5 text-sm cursor-pointer ${QUIET}`}>
              {selfie ? t('retakeSelfie') : t('takeSelfie')}
              <input type="file" accept="image/*" capture="user" className="hidden" onChange={onSelfie} />
            </label>
            {selfie && (
              <button type="button" className={`px-3 py-1.5 text-sm ${QUIET}`}
                onClick={() => { setSelfie(''); setSelfieRemoved(true); }}>{t('removeSelfie')}</button>
            )}
          </div>
        </div>
      </div>
      <Field id="f-bio" label={t('bio')} hint={`${(form.bio || '').length}/100`}>
        <textarea id="f-bio" className={INPUT} rows="2" maxLength="100" value={form.bio || ''} onChange={set('bio')} placeholder={t('bioHint')} />
      </Field>
      <div className="flex gap-2">
        <button type="button" onClick={pasteBio} className={`flex-1 py-2 text-sm ${QUIET}`}>{t('pasteBio')}</button>
        {(form.instagram || (!editing && main === 'instagram' && mainHandle)) && (
          <a className={`flex-1 py-2 text-sm text-center ${QUIET}`} target="_blank" rel="noopener noreferrer"
            href={`https://instagram.com/${normaliseHandle('instagram', form.instagram || mainHandle)}`}>{t('openInstagram')}</a>
        )}
      </div>
      <p className="text-xs text-gray-600 dark:text-gray-400">{t('visibleNotice')}</p>
      <ErrorBox>{error}</ErrorBox>
      <div className="flex gap-3">
        <button type="button" onClick={onCancel} className={`flex-1 py-3 ${QUIET}`}>{t('cancel')}</button>
        <button type="submit" disabled={busy} className={`flex-1 py-3 ${PRIMARY}`}>{busy ? t('working') : submitLabel}</button>
      </div>
    </form>
  );
};
