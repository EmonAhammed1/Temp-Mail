import SharedInbox from './SharedInbox';

// The URL is the credential, so keep it out of search engines and Referer headers
export const metadata = {
  title: 'Shared Inbox - Emons Temp Mail',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default async function SharedInboxPage({ params }) {
  const { token } = await params;
  return <SharedInbox token={token} />;
}
