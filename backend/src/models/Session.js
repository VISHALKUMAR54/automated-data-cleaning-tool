const mongoose = require('mongoose');

const sessionSchema = new mongoose.Schema({
  sessionId: { type: String, required: true, unique: true, index: true },
  originalFilename: { type: String },
  fileMeta: { type: Object },
  profilingReport: { type: Object },
  status: { type: String, default: 'created' },
  mode: { type: String, enum: ['supervised', 'automated'], default: 'automated' },
  userId: { type: String },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

sessionSchema.pre('save', function () {
  this.updatedAt = new Date();
});

module.exports = mongoose.model('Session', sessionSchema);
