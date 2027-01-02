import React, { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useNavigate, useSearchParams } from 'react-router-dom';
import { Moon, Sun } from 'lucide-react';
import { DEMO_ID, createTrain, saveToken } from './api';
import { Footer, INPUT, PRIMARY, Page, ProfileForm, QUIET } from './ui';
import { LANGUAGES, getLanguage, setLanguage, t } from './i18n';
import LegalPage from './LegalPage';
import TrainPage from './TrainPage';

const Home = ({ onCreate, onOpen }) => {
  const [code, setCode] = useState('');
  return (
    <Page>
      <div className="text-center">
        <img src="/followtrain-icon.png" alt="" className="h-40 w-40 object-contain mx-auto mb-4" />
        <h1 className="text-4xl font-bold mb-2">FollowTrain</h1>
        <p className="text-gray-700 dark:text-gray-300">{t('tagline')}</p>
        <p className="text-gray-600 text-sm mb-8 dark:text-gray-400">{t('noLogin')}</p>
        <button type="button" onClick={onCreate} className={`px-6 py-3 w-full mb-3 ${PRIMARY}`}>{t('createTrain')}</button>
        <button type="button" onClick={() => onOpen(DEMO_ID)} className={`px-6 py-3 w-full ${QUIET}`}>{t('tryDemo')}</button>
        <div className="flex items-center gap-3 my-5 text-sm text-gray-600 dark:text-gray-400">
          <span className="flex-1 border-t border-gray-300 dark:border-gray-600" />{t('or')}<span className="flex-1 border-t border-gray-300 dark:border-gray-600" />
        </div>
        <form onSubmit={(e) => { e.preventDefault(); onOpen(code); }} className="space-y-2">
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} maxLength="6" aria-label={t('enterCode')} placeholder={t('enterCode')}
            autoComplete="off" className={`${INPUT} py-3 text-center font-mono tracking-widest`} />
          <button type="submit" disabled={code.length !== 6} className={`w-full px-6 py-3 disabled:opacity-50 disabled:cursor-not-allowed ${QUIET}`}>{t('joinTrain')}</button>
        </form>
        <Footer />
      </div>
    </Page>
  );
};

const Main = ({ dark }) => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const id = (params.get('train') || '').toUpperCase();
  const open = (trainId) => { setCreating(false); navigate(`/?train=${trainId}`); };

  // A host link carries the host token after "#", which browsers never send to a server.
  const hash = window.location.hash;
  if (id && hash.startsWith('#host=')) {
    saveToken(id, hash.slice(6));
    window.history.replaceState(window.history.state, '', `/?train=${id}`);
  }

  if (id) return <TrainPage key={id} id={id} dark={dark} onHome={() => navigate('/')} />;
  if (creating) {
    const submit = async (profile, trainName) => {
      const created = await createTrain(trainName, profile);
      saveToken(created.id, created.token);
      open(created.id);
    };
    return (
      <Page>
        <h1 className="text-2xl font-bold mb-6">{t('createTrain')}</h1>
        <ProfileForm withTrainName submitLabel={t('createTrain')} onSubmit={submit} onCancel={() => setCreating(false)} />
        <Footer />
      </Page>
    );
  }
  return <Home onCreate={() => setCreating(true)} onOpen={open} />;
};

const HEADER_BTN = 'h-9 min-w-[2.25rem] px-2 bg-white/15 text-white text-sm font-medium rounded-full flex items-center justify-center border border-white/30 hover:bg-white/25';

const App = () => {
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem('theme');
    return saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  });
  const [language, setLanguageState] = useState(getLanguage);

  useEffect(() => { document.documentElement.classList.toggle('dark', dark); }, [dark]);
  useEffect(() => { document.documentElement.lang = getLanguage(); }, []);

  const toggleDark = () => { localStorage.setItem('theme', dark ? 'light' : 'dark'); setDark(!dark); };
  const other = LANGUAGES.find((l) => l.code !== language);
  const switchLanguage = () => { setLanguage(other.code); setLanguageState(other.code); };

  return (
    <div className="font-sans">
      <header className="fixed inset-x-0 top-0 z-40 bg-gradient-to-r from-purple-700 via-pink-600 to-red-500 text-white shadow-md dark:from-gray-900 dark:via-gray-900 dark:to-gray-800"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="h-14 max-w-4xl mx-auto px-4 flex items-center justify-between gap-2">
          <a href="/" className="flex items-center gap-2 font-bold text-lg leading-none">
            <img src="/followtrain-icon.png" alt="" className="h-8 w-8 object-contain" />
            FollowTrain
          </a>
          <div className="flex gap-2">
            <button type="button" onClick={switchLanguage} className={HEADER_BTN} title={t('language')} lang={other.code}>{other.code === 'zh' ? '中文' : 'EN'}</button>
            <button type="button" onClick={toggleDark} className={HEADER_BTN} aria-label={t(dark ? 'lightMode' : 'darkMode')} title={t(dark ? 'lightMode' : 'darkMode')}>{dark ? <Sun size={18} /> : <Moon size={18} />}</button>
          </div>
        </div>
      </header>
      <div style={{ paddingTop: 'calc(3.5rem + env(safe-area-inset-top))' }}>
        <Routes>
          <Route path="/" element={<Main dark={dark} />} />
          <Route path="/terms" element={<LegalPage type="terms" />} />
          <Route path="/privacy" element={<LegalPage type="privacy" />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </div>
  );
};

export default App;
