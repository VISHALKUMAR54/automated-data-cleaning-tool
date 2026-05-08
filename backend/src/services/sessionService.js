const { getRedis } = require('../config/redis');
const { v4: uuidv4 } = require('uuid');

const SESSION_TTL = 60 * 60 * 24; // 24 hours

/**
 * Create a new session in Redis.
 */
async function createSession(data = {}) {
  const redis = getRedis();
  const sessionId = uuidv4();
  const session = {
    sessionId,
    status: 'created',
    createdAt: new Date().toISOString(),
    ...data,
  };
  await redis.set(`session:${sessionId}`, JSON.stringify(session), 'EX', SESSION_TTL);
  return session;
}

/**
 * Get session by ID from Redis.
 */
async function getSession(sessionId) {
  const redis = getRedis();
  const raw = await redis.get(`session:${sessionId}`);
  return raw ? JSON.parse(raw) : null;
}

/**
 * Update session data in Redis.
 */
async function updateSession(sessionId, updates) {
  const redis = getRedis();
  const existing = await getSession(sessionId);
  if (!existing) return null;

  const updated = { ...existing, ...updates, updatedAt: new Date().toISOString() };
  await redis.set(`session:${sessionId}`, JSON.stringify(updated), 'EX', SESSION_TTL);
  return updated;
}

/**
 * Delete session from Redis.
 */
async function deleteSession(sessionId) {
  const redis = getRedis();
  await redis.del(`session:${sessionId}`);
}

module.exports = { createSession, getSession, updateSession, deleteSession };
