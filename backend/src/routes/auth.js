const express = require('express');
const passport = require('passport');
const { Strategy: GoogleStrategy } = require('passport-google-oauth20');
const User = require('../models/User');
const { AppError } = require('../middleware/errorHandler');

const router = express.Router();

// ── Passport Google OAuth setup ───────────────────────────────────────
if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: process.env.GOOGLE_CALLBACK_URL || 'http://localhost:4000/auth/google/callback',
  }, async (accessToken, refreshToken, profile, done) => {
    try {
      let user = await User.findOne({ googleId: profile.id });
      if (!user) {
        user = await User.create({
          googleId: profile.id,
          email: profile.emails?.[0]?.value || '',
          displayName: profile.displayName,
          photo: profile.photos?.[0]?.value || '',
          provider: 'google',
        });
      }
      done(null, user);
    } catch (err) {
      done(err);
    }
  }));

  passport.serializeUser((user, done) => done(null, user.id));
  passport.deserializeUser(async (id, done) => {
    try {
      const user = await User.findById(id);
      done(null, user);
    } catch (err) {
      done(err);
    }
  });

  router.use(passport.initialize());
  router.use(passport.session());
}

// ── Google OAuth routes ───────────────────────────────────────────────
router.get('/google', passport.authenticate('google', { scope: ['profile', 'email'] }));

router.get('/google/callback',
  passport.authenticate('google', { failureRedirect: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/auth?error=auth_failed` }),
  (req, res) => {
    res.redirect(process.env.FRONTEND_URL || 'http://localhost:5173');
  }
);

// ── Local auth: signup ────────────────────────────────────────────────
router.post('/signup', async (req, res, next) => {
  try {
    const { email, password, displayName } = req.body;
    if (!email || !password || !displayName) {
      throw new AppError('Email, password, and display name are required.', 400, 'VALIDATION_ERROR');
    }

    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) throw new AppError('Email already registered.', 409, 'USER_EXISTS');

    const user = await User.create({ email, password, displayName, provider: 'local' });

    // Set session
    req.session.userId = user._id.toString();
    req.session.save();

    res.status(201).json(user.toPublic());
  } catch (err) {
    next(err);
  }
});

// ── Local auth: login ─────────────────────────────────────────────────
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) throw new AppError('Email and password are required.', 400, 'VALIDATION_ERROR');

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) throw new AppError('Invalid credentials.', 401, 'INVALID_CREDENTIALS');

    const valid = await user.comparePassword(password);
    if (!valid) throw new AppError('Invalid credentials.', 401, 'INVALID_CREDENTIALS');

    req.session.userId = user._id.toString();
    req.session.save();

    res.json(user.toPublic());
  } catch (err) {
    next(err);
  }
});

// ── Get current user ──────────────────────────────────────────────────
router.get('/me', async (req, res, next) => {
  try {
    // Check session
    if (req.session?.userId) {
      const user = await User.findById(req.session.userId);
      if (user) return res.json(user.toPublic());
    }
    // Check passport
    if (req.user) return res.json(req.user.toPublic());

    res.status(401).json({ status: 'error', message: 'Not authenticated.' });
  } catch (err) {
    next(err);
  }
});

// ── Logout ────────────────────────────────────────────────────────────
router.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.json({ status: 'ok', message: 'Logged out.' });
  });
});

module.exports = router;
