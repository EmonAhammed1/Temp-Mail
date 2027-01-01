import mongoose from 'mongoose';

const InboxSchema = new mongoose.Schema({
  address: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    index: true,
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    // Admin-created inboxes belong to no user
    required: function () {
      return !this.createdByAdmin;
    },
    index: true,
  },
  createdByAdmin: {
    type: Boolean,
    default: false,
  },
  // Secret part of the public /shared/<token> link (admin-created inboxes only)
  shareToken: {
    type: String,
    unique: true,
    sparse: true,
  },
  // Set when the mailbox lives on tempamail.com; its emails are read from there. Secret, like a password
  tempamailKey: {
    type: String,
    select: false,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

export default mongoose.models.Inbox || mongoose.model('Inbox', InboxSchema);
