'use client';

import { useEffect, useState } from 'react';

const POLL_INTERVAL_MS = 5000;

// Never add allow-scripts to the iframe: a script in an email could read this page's URL, which holds the secret token.
// allow-same-origin is only there so fitEmail can measure the email, and is safe while scripts stay blocked.
const emailDocument = (html) => `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8">
    <meta name="referrer" content="no-referrer">
    <base target="_blank">
    <style>
      body { margin: 0; padding: 16px; font: 14px/1.6 system-ui, sans-serif; color: #333; background: #fff; overflow-wrap: break-word; }
      img, table { max-width: 100%; }
      img { height: auto; }
      a { overflow-wrap: anywhere; }
      .fit, .fit :not(img) { width: auto !important; min-width: 0 !important; max-width: 100% !important; }
    </style>
  </head>
  <body>${html}</body>
</html>`;

// Emails are often built at a fixed desktop width: on a narrow screen drop the fixed widths, then shrink what is still too wide
const fitEmail = ({ target }) => {
  const doc = target.contentDocument;
  if (!doc?.body) return;
  const { documentElement: root, body } = doc;
  if (root.scrollWidth > root.clientWidth) body.classList.add('fit');
  if (root.scrollWidth > root.clientWidth) body.style.zoom = Math.max(0.5, root.clientWidth / root.scrollWidth);
};

const formatDate = (date) => new Date(date).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

export default function SharedInbox({ token }) {
  const [address, setAddress] = useState('');
  const [emails, setEmails] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [status, setStatus] = useState('loading'); // 'loading' | 'ready' | 'invalid' | 'error'
  const [copied, setCopied] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshCount, setRefreshCount] = useState(0); // Bumping this restarts polling with an immediate load

  useEffect(() => {
    let timer;
    let cancelled = false;
    let pollMs = POLL_INTERVAL_MS;

    const load = async () => {
      let next = 'error';
      try {
        const [res] = await Promise.all([
          fetch(`/api/shared/${encodeURIComponent(token)}`, { cache: 'no-store' }),
          // Keep the spinner up long enough to be seen after a click on Refresh
          refreshCount > 0 && new Promise((resolve) => setTimeout(resolve, 500)),
        ]);
        const data = await res.json();
        if (cancelled) return;
        if (data.pollMs) pollMs = data.pollMs;
        if (res.ok) {
          setAddress(data.address);
          setEmails(data.emails);
          next = 'ready';
        } else if (res.status === 404) {
          next = 'invalid';
        }
      } catch {
        if (cancelled) return;
      }
      setStatus(next);
      setRefreshing(false);
      if (next !== 'invalid') timer = setTimeout(load, pollMs);
    };

    load();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [token, refreshCount]);

  const refresh = () => {
    setRefreshing(true);
    setRefreshCount((count) => count + 1);
  };

  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard access denied; the address is visible to select by hand
    }
  };

  const selected = emails.find((email) => email._id === selectedId);

  return (
    <div className="app-container mail-app shared-page">
      <header className="app-header">
        <h1 className="app-logo">
          Emons <span>Temp Mail</span>
        </h1>
      </header>

      {status === 'invalid' ? (
        <div className="empty-state">
          <h2>This link no longer works</h2>
          <p>It may have been replaced or removed. Ask the person who shared it for a new link.</p>
        </div>
      ) : !address ? (
        <div className="empty-state" role="status">
          <p>{status === 'error' ? 'Could not load this inbox. Retrying...' : 'Loading inbox...'}</p>
        </div>
      ) : (
        <main className="shared-main">
          <h2 className="shared-title">Your Email Address</h2>
          <p className="shared-mail">{address}</p>
          <div className="shared-actions">
            <button type="button" className="btn-primary" onClick={copyAddress}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                {copied ? <path d="M5 12l5 5L20 7" /> : <path d="M9 9h11v11H9zM5 15H4V4h11v1" />}
              </svg>
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button type="button" className="btn-secondary" onClick={refresh} disabled={refreshing}>
              <svg viewBox="0 0 24 24" aria-hidden="true" className={refreshing ? 'shared-spin' : ''}>
                <path d="M20 11a8 8 0 1 0-2.3 6.3M20 4v7h-7" />
              </svg>
              Refresh
            </button>
          </div>

          <section className="shared-box" aria-label="Inbox">
            {selected ? (
              <>
                {/* autoFocus also brings the top of the email into view after a click far down the list */}
                <button type="button" className="shared-back" onClick={() => setSelectedId(null)} autoFocus>
                  ← Back to inbox
                </button>
                <div className="shared-email-head">
                  <h2>{selected.subject}</h2>
                  <p>From: <span>{selected.from}</span></p>
                  <p>{formatDate(selected.createdAt)}</p>
                </div>
                {selected.bodyHtml ? (
                  <iframe
                    key={selected._id}
                    className="shared-body"
                    title="Email content"
                    sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                    onLoad={fitEmail}
                    srcDoc={emailDocument(selected.bodyHtml)}
                  />
                ) : (
                  <p className="shared-text">{selected.bodyText || '(This email has no content)'}</p>
                )}
              </>
            ) : (
              <>
                <div className="shared-box-head">
                  <h2>Inbox</h2>
                  <p>Refreshes automatically</p>
                </div>
                {status === 'error' && (
                  <p className="shared-warning" role="status">Connection problem. Showing the last loaded emails.</p>
                )}
                {emails.length === 0 ? (
                  <p className="shared-waiting">Waiting for incoming emails...</p>
                ) : (
                  <ul className="shared-mails">
                    {emails.map((email) => (
                      <li key={email._id}>
                        <button type="button" onClick={() => setSelectedId(email._id)}>
                          <span className="shared-from">{email.from}</span>
                          <span className="shared-time">{formatDate(email.createdAt)}</span>
                          <span className="shared-subject">{email.subject}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </section>
        </main>
      )}
    </div>
  );
}
