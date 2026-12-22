import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ErrorBox, Footer, Page } from './ui';
import { t } from './i18n';

const LegalPage = ({ type }) => {
  const navigate = useNavigate();
  const [content, setContent] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setContent(null);
    setFailed(false);
    fetch(type === 'terms' ? '/TERMS.txt' : '/PRIVACY.txt')
      .then((response) => (response.ok ? response.text() : Promise.reject(new Error(response.status))))
      .then(setContent)
      .catch(() => setFailed(true));
  }, [type]);

  return (
    <Page wide>
      <button type="button" onClick={() => navigate('/')} className="mb-4 font-medium text-purple-600 hover:underline dark:text-purple-400">← {t('home')}</button>
      {failed ? <ErrorBox>{t('err_NETWORK')}</ErrorBox> : <pre className="whitespace-pre-wrap font-sans leading-relaxed">{content ?? t('loading')}</pre>}
      <Footer />
    </Page>
  );
};

export default LegalPage;
