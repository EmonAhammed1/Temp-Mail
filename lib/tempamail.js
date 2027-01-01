// Reads mailboxes on tempamail.com through the API its own site uses (not officially documented, so it may change).
// The mailbox key gives full control of the mailbox: never send it to the public page or write it to logs.
const API = 'https://api.tempamail.com/v1';
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

async function post(path, params) {
  const res = await fetch(`${API}/${path}`, {
    method: 'POST',
    body: new URLSearchParams(params),
    cache: 'no-store',
    signal: AbortSignal.timeout(4500),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`tempamail.com answered ${res.status}`);
  return res.json();
}

// Connections to their server sometimes stall, and a second try usually gets through at once
const call = (path, params) => post(path, params).catch(() => post(path, params));

// "https://tempamail.com/access?key=<uuid>" -> "<uuid>", or null for anything else
export function parseAccessLink(link) {
  try {
    const url = new URL(link.trim());
    const key = url.searchParams.get('key');
    const isAccessLink = /^(www\.)?tempamail\.com$/.test(url.hostname) && url.pathname.replace(/\/$/, '') === '/access';
    return isAccessLink && UUID.test(key) ? key.toLowerCase() : null;
  } catch {
    return null;
  }
}

// The mailbox's email address, or null if the key is not valid
export async function fetchAddress(key) {
  const data = await call('manage', {
    action: 'access',
    email_uuid: key,
    client_uuid: 'unknown',
    app_uuid: 'a5x-cj6a-ka1q', // The id tempamail.com's own page sends
  });
  return data?.email?.address?.toLowerCase() || null;
}

// The mailbox's emails, newest first, in the same shape as our own
export async function fetchEmails(key) {
  const data = await call('messages', { email_uuid: key, client_uuid: 'unknown', last_message_id: '0' });
  if (!Array.isArray(data?.messages)) throw new Error('tempamail.com sent an unexpected answer');

  return data.messages
    .map(({ id, sender, subject, body, created_at }) => {
      const isHtml = /<[a-z!][^>]*>/i.test(body || '');
      return {
        _id: String(id),
        from: sender?.name ? `${sender.name} <${sender.address}>` : sender?.address || 'Unknown sender',
        subject: subject || '(No Subject)',
        bodyHtml: isHtml ? body : '',
        bodyText: isHtml ? '' : body || '',
        createdAt: created_at,
      };
    })
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}
