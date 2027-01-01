'use client';

import { useEffect, useState } from 'react';

const POLL_INTERVAL_MS = 5000;

// No allow-scripts on the iframe: a script in an email could read this page's URL, which holds the secret token
const emailDocument = (html) => `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8">
    <meta name="referrer" content="no-referrer">
    <base target="_blank">
    <style>
      body { margin: 0; padding: 16px; font: 14px/1.6 system-ui, sans-serif; color: #333; background: #fff; overflow-wrap: anywhere; }
      img, table { max-width: 100%; }
      img { height: auto; }
    </style>
  </head>
  <body>${html}</body>
</html>`;

export default function SharedInbox({ token }) {
  const [address, setAddress] = useState('');
  const [emails, setEmails] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [status, setStatus] = useState('loading'); // 'loading' | 'ready' | 'invalid' | 'error'
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let timer;
    let cancelled = false;

    const load = async () => {
      let next = 'error';
      try {
        const res = await fetch(`/api/shared/${encodeURIComponent(token)}`, { cache: 'no-store' });
        const data = await res.json();
        if (cancelled) return;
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
      if (next !== 'invalid') timer = setTimeout(load, POLL_INTERVAL_MS);
    };

    load();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [token]);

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
    <div className="app-container mail-app">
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
        <>
          <section className="glass-panel shared-address">
            <div>
              <p className="reader-to">Shared inbox</p>
              <p className="address-text">{address}</p>
            </div>
            <button className="btn-secondary address-copy" onClick={copyAddress}>
              {copied ? 'Copied' : 'Copy address'}
            </button>
          </section>

          {status === 'error' && (
            <p className="shared-warning" role="status">Connection problem. Showing the last loaded emails.</p>
          )}

          <main className={`shared-layout ${selected ? 'has-selection' : ''}`}>
            <section className="glass-panel shared-list" aria-label="Emails">
              <h2 className="pane-title">Inbox ({emails.length})</h2>
              {emails.length === 0 ? (
                <div className="empty-state">
                  <p>No emails yet. New ones appear here automatically.</p>
                </div>
              ) : (
                <div className="emails-scroll">
                  {emails.map((email) => (
                    <button
                      key={email._id}
                      type="button"
                      className={`email-card shared-card ${email._id === selectedId ? 'active' : ''}`}
                      aria-pressed={email._id === selectedId}
                      onClick={() => setSelectedId(email._id)}
                    >
                      <span className="email-card-header">
                        <span className="email-card-sender">{email.from}</span>
                        <span className="email-card-time">{new Date(email.createdAt).toLocaleString()}</span>
                      </span>
                      <span className="email-card-subject">{email.subject}</span>
                      <span className="email-card-preview">{email.bodyText?.slice(0, 120)}</span>
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section className="glass-panel shared-reader" aria-label="Selected email">
              {selected ? (
                <>
                  <button type="button" className="btn-back-mobile" onClick={() => setSelectedId(null)}>
                    ← Back to inbox
                  </button>
                  <div className="reader-header">
                    <div className="reader-meta">
                      <h2 className="reader-subject">{selected.subject}</h2>
                      <p className="reader-from">From: <span>{selected.from}</span></p>
                      <p className="reader-date">{new Date(selected.createdAt).toLocaleString()}</p>
                    </div>
                  </div>
                  {selected.bodyHtml ? (
                    <iframe
                      key={selected._id}
                      className="reader-body-iframe shared-body"
                      title="Email content"
                      sandbox="allow-popups allow-popups-to-escape-sandbox"
                      srcDoc={emailDocument(selected.bodyHtml)}
                    />
                  ) : (
                    <p className="reader-body-text">{selected.bodyText || '(This email has no content)'}</p>
                  )}
                </>
              ) : (
                <div className="empty-state">
                  <p>Select an email to read it.</p>
                </div>
              )}
            </section>
          </main>
        </>
      )}
    </div>
  );
}
