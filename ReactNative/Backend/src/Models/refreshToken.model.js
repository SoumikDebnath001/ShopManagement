import mongoose from 'mongoose';

// One document per refresh token ever issued. All tokens from one login share a
// `family` (the session id). Rotation marks the old token as used and issues a new
// one in the same family. If a used token is ever presented again, someone copied
// it: the whole family is revoked, logging out both the attacker and the victim.
const refreshTokenSchema = new mongoose.Schema(
  {
    // Which kind of account owns this session. Admin and employee tokens are never
    // interchangeable: every lookup is scoped by role.
    role: { type: String, enum: ['admin', 'employee'], required: true },
    // Points into the admins or employees collection, depending on `role`.
    user: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    family: { type: String, required: true, index: true },
    // SHA-256 of the token. The raw token is never stored, so a database leak
    // does not hand out working sessions.
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    // Absolute end of the session; rotation can never extend past this.
    sessionExpiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },     // set when rotated
    revokedAt: { type: Date, default: null },  // set on logout or reuse detection
    revokedReason: { type: String, default: null },
    userAgent: { type: String, maxlength: 512 },
    ip: { type: String, maxlength: 64 },
  },
  { timestamps: true }
);

// MongoDB deletes each document automatically once its session can no longer be used.
refreshTokenSchema.index({ sessionExpiresAt: 1 }, { expireAfterSeconds: 0 });

const refreshTokenModel = mongoose.model('refreshTokens', refreshTokenSchema);

export default refreshTokenModel;
