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
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

export default mongoose.models.Inbox || mongoose.model('Inbox', InboxSchema);
