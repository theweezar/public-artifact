import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import mermaidUrl from 'mermaid/dist/mermaid.min.js?url';
import fontsUrl from '@app-fonts?url';
import { loaders, salt, summary } from './generated/bundle';
import { downloadPdf } from './lib/pdf.js';
import { deriveKey, open } from './lib/vault.js';
import { clearSession, loadSession, saveSession } from './lib/session.js';

// Routes: #/ lists article names, #/g/<id> the languages of one, #/a/<id>[/<section>] shows one.
const parseRoute = () => {
  const [, kind = '', id = '', section = ''] = location.hash.split('/');
  return { kind, id, section };
};

export function App() {
  const [auth, setAuth] = useState(null); // { key, expires, index }
  const [checking, setChecking] = useState(true);
  const [route, setRoute] = useState(parseRoute);

  const signOut = useCallback(() => { clearSession(); setAuth(null); }, []);
  const unlock = useCallback(async (session) => {
    const index = JSON.parse(await open(summary, session.key, salt));
    setAuth({ ...session, index });
  }, []);

  useEffect(() => {
    const session = loadSession(salt);
    if (!session) { setChecking(false); return; }
    unlock(session).catch(clearSession).finally(() => setChecking(false));
  }, [unlock]);

  useEffect(() => {
    const onChange = () => setRoute(parseRoute());
    addEventListener('hashchange', onChange);
    return () => removeEventListener('hashchange', onChange);
  }, []);

  useEffect(() => {
    if (!auth) return undefined;
    // Checked on a timer and on return to the tab: timers pause while a device sleeps.
    const check = () => { if (Date.now() >= auth.expires) signOut(); };
    const timer = setInterval(check, 60_000);
    document.addEventListener('visibilitychange', check);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', check); };
  }, [auth, signOut]);

  if (checking) return <p class="status">Loading…</p>;
  if (!auth) return <SignIn onSignedIn={unlock} />;
  if (route.kind === 'a') {
    for (const group of auth.index) {
      const article = group.locales.find((l) => l.article?.id === route.id)?.article;
      if (article) {
        return <Article key={article.id} entry={article} back={`#/g/${group.id}`} section={route.section}
          authKey={auth.key} onSignOut={signOut} />;
      }
    }
  }
  const group = route.kind === 'g' && auth.index.find((item) => item.id === route.id);
  return group
    ? <Languages key={group.id} group={group} onSignOut={signOut} />
    : <List index={auth.index} onSignOut={signOut} />;
}

function SignIn({ onSignedIn }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const key = await deriveKey(form.get('username'), form.get('password'), salt);
      await open(summary, key, salt); // proves the credentials before anything is stored
      await onSignedIn(saveSession(key, salt));
    } catch {
      setError(window.isSecureContext ? 'Wrong username or password.' : 'Open this site over HTTPS.');
      setBusy(false);
    }
  };

  return (
    <form class="panel" onSubmit={submit}>
      <h1>Sign in</h1>
      <label>Username<input name="username" autocomplete="username" required autofocus /></label>
      <label>Password<input name="password" type="password" autocomplete="current-password" required /></label>
      {error && <p class="error" role="alert">{error}</p>}
      <button disabled={busy}>{busy ? 'Checking…' : 'Sign in'}</button>
      <small>You stay signed in on this browser for 1 day.</small>
    </form>
  );
}

function List({ index, onSignOut }) {
  const [query, setQuery] = useState('');
  useEffect(() => { document.title = 'Private Artifact'; }, []);
  const needle = query.trim().toLowerCase();
  const shown = index.filter((group) => [group.name, group.folder, ...group.locales.map((l) => l.article?.title)]
    .join(' ').toLowerCase().includes(needle));

  return (
    <main class="list">
      <header><h1>Artifact Archive</h1><button onClick={onSignOut}>Sign out</button></header>
      <input type="search" aria-label="Search articles" placeholder="Search" value={query}
        onInput={(e) => setQuery(e.currentTarget.value)} />
      <ul>
        {shown.map((group) => (
          <li key={group.id}><a href={`#/g/${group.id}`}>{group.name}</a></li>
        ))}
      </ul>
      {!shown.length && <p class="status">No article matches.</p>}
    </main>
  );
}

function Languages({ group, onSignOut }) {
  useEffect(() => { document.title = group.name; }, [group]);
  return (
    <main class="list">
      <header><h1>{group.name}</h1><button onClick={onSignOut}>Sign out</button></header>
      <ul>
        {group.locales.map(({ label, article }) => (article ? (
          <li key={label}>
            <a href={`#/a/${article.id}`}>{label}</a>
            {article.updated && <span>Updated {article.updated}</span>}
          </li>
        ) : (
          <li key={label} class="na">{label} <span>— not available yet</span></li>
        )))}
      </ul>
      <p><a href="#/">← Artifact Archive</a></p>
    </main>
  );
}

function Article({ entry, back, section, authKey, onSignOut }) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const frame = useRef(null);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const firstSection = useRef(section);

  useEffect(() => {
    let objectUrl = '';
    let stale = false;
    document.title = entry.title;
    loaders[entry.id]()
      .then((mod) => open(mod.default, authKey, salt))
      .then((source) => {
        if (stale) return;
        // The frame's address is a blob, so the library needs a full address.
        const html = source.replaceAll('__MERMAID_URL__', new URL(mermaidUrl, document.baseURI).href)
          .replaceAll('__FONTS_URL__', new URL(fontsUrl, document.baseURI).href)
          .replaceAll('__SITE_URL__', new URL('./', document.baseURI).href);
        // A Blob URL (not srcdoc) keeps the article's scripts and #section links working.
        objectUrl = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
        setUrl(objectUrl);
      })
      .catch(() => !stale && setError('This article could not be opened. Reload the page.'));
    return () => { stale = true; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [entry.id, authKey]);

  // Keep the address bar in step with the section shown inside the frame, so links can be shared.
  const followSections = () => {
    setReady(true);
    const win = frame.current.contentWindow;
    win.addEventListener('hashchange', () => {
      const name = win.location.hash.slice(1);
      history.replaceState(null, '', `#/a/${entry.id}${name ? `/${name}` : ''}`);
    });
  };

  const savePdf = async () => {
    setSaving(true);
    setPdfError('');
    try {
      await downloadPdf(frame.current.contentWindow, entry.title);
    } catch {
      setPdfError('The PDF could not be made. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div class="viewer">
      <header hidden={saving}>
        {pdfError && <span class="error" role="alert">{pdfError}</span>}
        {__PDF_MODE__ !== 'off' && (
          <button onClick={savePdf} disabled={!ready || saving}>Download PDF</button>
        )}
        <button onClick={onSignOut}>Sign out</button>
      </header>
      {error && <p class="status error" role="alert">{error} <a href={back}>Back</a></p>}
      {!url && !error && <p class="status">Opening…</p>}
      {url && <iframe ref={frame} title={entry.title} onLoad={followSections}
        src={firstSection.current ? `${url}#${firstSection.current}` : url} />}
    </div>
  );
}
