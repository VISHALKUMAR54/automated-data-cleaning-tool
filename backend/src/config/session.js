const session = require('express-session');
const RedisStore = require('connect-redis').default;
const { getRedis } = require('./redis');

const sessionMiddleware = session({
  store: new RedisStore({ client: getRedis() }),
  secret: process.env.SESSION_SECRET || 'dev-secret-change-me',
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: false, // Set to true in production with HTTPS
    httpOnly: true,
    maxAge: 24 * 60 * 60 * 1000, // 24 hours
    sameSite: 'lax',
  },
});

module.exports = { sessionMiddleware };
