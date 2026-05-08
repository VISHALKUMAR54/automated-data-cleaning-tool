const mongoose = require('mongoose');

const pipelineSchema = new mongoose.Schema({
  name: { type: String, required: true },
  description: { type: String, default: '' },
  steps: { type: Array, required: true },
  userId: { type: String },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

pipelineSchema.pre('save', function () {
  this.updatedAt = new Date();
});

module.exports = mongoose.model('Pipeline', pipelineSchema);
