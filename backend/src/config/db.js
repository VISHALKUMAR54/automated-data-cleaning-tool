const mongoose = require('mongoose');

async function connectDB() {
  const uri = process.env.MONGO_URI || 'mongodb://localhost:27017/automated_data_cleaning';
  try {
    await mongoose.connect(uri);
    console.log('✅  MongoDB connected');
  } catch (err) {
    console.error('❌  MongoDB connection error:', err.message);
    // Non-fatal — app can still work with Redis sessions
  }
}

module.exports = { connectDB };
