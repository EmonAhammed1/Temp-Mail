import crypto from 'crypto';
import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import dbConnect from '@/lib/db';
import Email from '@/models/Email';
import Inbox from '@/models/Inbox';
import { isAdminRequest } from '@/lib/auth';

const DOMAIN = process.env.NEXT_PUBLIC_DOMAIN || 'lumina-mail.my';

const createShareToken = () => crypto.randomBytes(32).toString('base64url');

const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

function serverError(action, error) {
  console.error(`[API Admin Inboxes ${action} Error]:`, error);
  return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
}

// GET /api/admin/inboxes - List admin-created inboxes with their share tokens
export async function GET(req) {
  if (!isAdminRequest(req)) return unauthorized();

  try {
    await dbConnect();
    const inboxes = await Inbox.find({ createdByAdmin: true }).sort({ createdAt: -1 }).lean();
    const counts = await Email.aggregate([
      { $match: { to: { $in: inboxes.map((inbox) => inbox.address) } } },
      { $group: { _id: '$to', count: { $sum: 1 } } },
    ]);
    const countByAddress = new Map(counts.map((item) => [item._id, item.count]));

    return NextResponse.json({
      success: true,
      inboxes: inboxes.map((inbox) => ({
        ...inbox,
        emailCount: countByAddress.get(inbox.address) || 0,
      })),
    });
  } catch (error) {
    return serverError('GET', error);
  }
}

// POST /api/admin/inboxes - Create an inbox and its share link (body: { prefix }; empty prefix = random)
export async function POST(req) {
  if (!isAdminRequest(req)) return unauthorized();

  try {
    const { prefix } = await req.json();
    const requested = typeof prefix === 'string' ? prefix.trim().toLowerCase() : '';

    if (requested && !/^[a-z0-9]+([._-][a-z0-9]+)*$/.test(requested)) {
      return NextResponse.json(
        { error: 'Use only letters, numbers, and single dots, hyphens or underscores between them' },
        { status: 400 }
      );
    }

    const address = `${requested || crypto.randomBytes(4).toString('hex')}@${DOMAIN}`.toLowerCase();

    await dbConnect();
    if (await Inbox.exists({ address })) {
      return NextResponse.json({ error: 'This email address is already in use' }, { status: 409 });
    }

    const inbox = await Inbox.create({
      address,
      createdByAdmin: true,
      shareToken: createShareToken(),
    });

    return NextResponse.json(
      { success: true, inbox: { ...inbox.toObject(), emailCount: 0 } },
      { status: 201 }
    );
  } catch (error) {
    if (error.code === 11000) {
      return NextResponse.json({ error: 'This email address is already in use' }, { status: 409 });
    }
    return serverError('POST', error);
  }
}

// PATCH /api/admin/inboxes - Replace the share link (body: { id }); the old link stops working
export async function PATCH(req) {
  if (!isAdminRequest(req)) return unauthorized();

  try {
    const { id } = await req.json();
    if (!mongoose.isValidObjectId(id)) {
      return NextResponse.json({ error: 'Valid inbox ID is required' }, { status: 400 });
    }

    await dbConnect();
    const shareToken = createShareToken();
    const result = await Inbox.updateOne({ _id: id, createdByAdmin: true }, { $set: { shareToken } });
    if (result.matchedCount === 0) {
      return NextResponse.json({ error: 'Inbox not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, shareToken });
  } catch (error) {
    return serverError('PATCH', error);
  }
}

// DELETE /api/admin/inboxes?id=... - Delete an admin-created inbox and its emails
export async function DELETE(req) {
  if (!isAdminRequest(req)) return unauthorized();

  try {
    const id = new URL(req.url).searchParams.get('id');
    if (!mongoose.isValidObjectId(id)) {
      return NextResponse.json({ error: 'Valid inbox ID is required' }, { status: 400 });
    }

    await dbConnect();
    const inbox = await Inbox.findOneAndDelete({ _id: id, createdByAdmin: true });
    if (!inbox) {
      return NextResponse.json({ error: 'Inbox not found' }, { status: 404 });
    }
    await Email.deleteMany({ to: inbox.address });

    return NextResponse.json({ success: true });
  } catch (error) {
    return serverError('DELETE', error);
  }
}
