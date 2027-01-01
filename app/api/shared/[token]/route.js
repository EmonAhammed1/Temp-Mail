import { NextResponse } from 'next/server';
import dbConnect from '@/lib/db';
import Email from '@/models/Email';
import Inbox from '@/models/Inbox';
import { fetchEmails } from '@/lib/tempamail';

const headers = { 'Cache-Control': 'private, no-store' };
const TEMPAMAIL_POLL_MS = 15000; // Slower than our own inboxes, to go easy on their server

// GET /api/shared/<token> - Read-only view of one admin-created inbox; the token is the only credential
export async function GET(_req, { params }) {
  try {
    const { token } = await params;

    await dbConnect();
    const inbox = await Inbox.findOne({ shareToken: token, createdByAdmin: true }).select('+tempamailKey').lean();
    if (!inbox) {
      return NextResponse.json({ error: 'This link is invalid or has been replaced' }, { status: 404, headers });
    }

    if (inbox.tempamailKey) {
      const pollMs = TEMPAMAIL_POLL_MS;
      try {
        const emails = await fetchEmails(inbox.tempamailKey);
        return NextResponse.json({ success: true, address: inbox.address, emails, pollMs }, { headers });
      } catch (error) {
        console.error('[API Shared Inbox] tempamail.com error:', error.message);
        return NextResponse.json({ error: 'Could not load emails right now', pollMs }, { status: 502, headers });
      }
    }

    const emails = await Email.find({ to: inbox.address })
      .select('from subject bodyHtml bodyText createdAt')
      .sort({ createdAt: -1 })
      .lean();

    return NextResponse.json({ success: true, address: inbox.address, emails }, { headers });
  } catch (error) {
    console.error('[API Shared Inbox Error]:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500, headers });
  }
}
