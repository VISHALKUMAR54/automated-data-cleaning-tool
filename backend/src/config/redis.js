const Redis = require('ioredis');

let redis = null;

async function initRedis() {
  const url = process.env.REDIS_URL || 'redis://localhost:6379';
  redis = new Redis(url, {
    maxRetriesPerRequest: 3,
    retryStrategy(times) {
      if (times > 5) return null;
      return Math.min(times * 200, 2000);
    },
  });

  redis.on('connect', () => console.log('✅  Redis connected'));
  redis.on('error', (err) => console.error('❌  Redis error:', err.message));

  // Wait for first connection
  await new Promise((resolve, reject) => {
    redis.once('ready', resolve);
    redis.once('error', reject);
    setTimeout(resolve, 3000); // Don't block startup forever
  });
}

function getRedis() {
  return redis;
}

module.exports = { initRedis, getRedis };
