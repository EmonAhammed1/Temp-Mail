'use client';

import { useEffect, useState } from 'react';

const DOMAIN = process.env.NEXT_PUBLIC_DOMAIN || 'lumina-mail.my';

const shareUrl = (inbox) => `${window.location.origin}/shared/${inbox.shareToken}`;

async function request(method, { query = '', body } = {}) {
  const res = await fetch(`/api/admin/inboxes${query}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}

export default function SharedInboxes({ addToast }) {
  const [inboxes, setInboxes] = useState(null); // null until loaded
  const [loadError, setLoadError] = useState('');
  const [prefix, setPrefix] = useState('');
  const [tempamailLink, setTempamailLink] = useState('');
  const [busy, setBusy] = useState(''); // 'create', 'import' or the id of the inbox being changed

  useEffect(() => {
    request('GET')
      .then((data) => setInboxes(data.inboxes))
      .catch((err) => setLoadError(err.message));
  }, []);

  const run = async (key, action) => {
    setBusy(key);
    try {
      await action();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy('');
    }
  };

  const create = (e, key, body, clearField) => {
    e.preventDefault();
    run(key, async () => {
      const { inbox } = await request('POST', { body });
      setInboxes((prev) => [inbox, ...(prev || [])]);
      clearField('');
      addToast(`${inbox.address} created with its share link`);
    });
  };

  const copyLink = async (inbox) => {
    try {
      await navigator.clipboard.writeText(shareUrl(inbox));
      addToast('Share link copied');
    } catch {
      addToast('Could not copy. Select the link and copy it by hand.', 'error');
    }
  };

  const regenerateLink = (inbox) => {
    if (!confirm(`Create a new link for ${inbox.address}?\nThe current link will stop working. Emails are kept.`)) return;
    run(inbox._id, async () => {
      const { shareToken } = await request('PATCH', { body: { id: inbox._id } });
      setInboxes((prev) => prev.map((item) => (item._id === inbox._id ? { ...item, shareToken } : item)));
      addToast('New link created. The old one no longer works.');
    });
  };

  const deleteInbox = (inbox) => {
    const effect = inbox.isTempamail
      ? 'Its share link will stop working. The mailbox on tempamail.com is not touched.'
      : 'Its link and all its emails will be removed permanently.';
    if (!confirm(`Delete ${inbox.address}?\n${effect}`)) return;
    run(inbox._id, async () => {
      await request('DELETE', { query: `?id=${inbox._id}` });
      setInboxes((prev) => prev.filter((item) => item._id !== inbox._id));
      addToast(`${inbox.address} deleted`);
    });
  };

  return (
    <section className="glass-panel shared-admin">
      <div>
        <h2>Shared Inboxes</h2>
        <p>Create an email address with a private link. Anyone with the link can read every email it receives, without logging in.</p>
      </div>

      <form className="shared-create" onSubmit={(e) => create(e, 'create', { prefix }, setPrefix)}>
        <input
          type="text"
          className="input-field"
          aria-label="Email name"
          placeholder="Name (leave empty for random)"
          value={prefix}
          onChange={(e) => setPrefix(e.target.value)}
          autoCapitalize="none"
          spellCheck={false}
        />
        <span className="shared-domain">@{DOMAIN}</span>
        <button type="submit" className="btn-primary" disabled={busy === 'create'}>
          {busy === 'create' ? 'Creating...' : 'Create Email'}
        </button>
      </form>

      <form className="shared-create" onSubmit={(e) => create(e, 'import', { tempamailLink }, setTempamailLink)}>
        <input
          type="text"
          inputMode="url"
          className="input-field"
          aria-label="tempamail.com link"
          placeholder="Or paste a tempamail.com link (https://tempamail.com/access?key=...)"
          value={tempamailLink}
          onChange={(e) => setTempamailLink(e.target.value)}
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          required
        />
        <button type="submit" className="btn-primary" disabled={busy === 'import'}>
          {busy === 'import' ? 'Generating...' : 'Generate Link'}
        </button>
      </form>

      {loadError ? (
        <p className="shared-warning" role="alert">Could not load shared inboxes: {loadError}</p>
      ) : !inboxes ? (
        <div className="shimmer shared-loading" />
      ) : inboxes.length === 0 ? (
        <p className="shared-none">No shared inboxes yet.</p>
      ) : (
        <ul className="shared-inboxes">
          {inboxes.map((inbox) => (
            <li key={inbox._id}>
              <div className="shared-inbox-info">
                <strong>{inbox.address}</strong>
                <span>
                  {inbox.isTempamail ? 'from tempamail.com' : `${inbox.emailCount} ${inbox.emailCount === 1 ? 'email' : 'emails'}`}
                </span>
                <input
                  className="input-field"
                  aria-label={`Share link for ${inbox.address}`}
                  value={shareUrl(inbox)}
                  onFocus={(e) => e.target.select()}
                  readOnly
                />
              </div>
              <div className="shared-inbox-actions">
                <button type="button" className="btn-primary" onClick={() => copyLink(inbox)}>Copy Link</button>
                <a className="btn-secondary" href={shareUrl(inbox)} target="_blank" rel="noreferrer">Open</a>
                <button type="button" className="btn-secondary" disabled={busy === inbox._id} onClick={() => regenerateLink(inbox)}>
                  Regenerate
                </button>
                <button type="button" className="btn-danger" disabled={busy === inbox._id} onClick={() => deleteInbox(inbox)}>
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
