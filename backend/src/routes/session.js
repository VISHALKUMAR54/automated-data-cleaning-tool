const express = require('express');
const { getSession, deleteSession } = require('../services/sessionService');
const { AppError } = require('../middleware/errorHandler');

const router = express.Router();

/**
 * GET /api/session/:sessionId
 */
router.get('/:sessionId', async (req, res, next) => {
  try {
    const session = await getSession(req.params.sessionId);
    if (!session) throw new AppError('Session not found.', 404, 'SESSION_NOT_FOUND');
    res.json(session);
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/session/:sessionId
 */
router.delete('/:sessionId', async (req, res, next) => {
  try {
    await deleteSession(req.params.sessionId);
    res.json({ status: 'ok', message: 'Session deleted.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
