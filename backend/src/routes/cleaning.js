const express = require('express');
const Joi = require('joi');
const { AppError } = require('../middleware/errorHandler');
const { startCleaningGraph, resumeGraph, getGraphStatus, undoStep, redoStep, sendChatMessage, getPreview, getAnalytics } = require('../services/pythonEngine');
const { getSession, updateSession } = require('../services/sessionService');

const router = express.Router();

// Validation schemas
const startSchema = Joi.object({
  sessionId: Joi.string().required(),
  mode: Joi.string().valid('supervised', 'automated').required(),
});

const resumeSchema = Joi.object({
  sessionId: Joi.string().required(),
  action: Joi.string().valid('approve', 'skip', 'override', 'finish_now').required(),
  overrides: Joi.object().default({}),
});

const undoRedoSchema = Joi.object({
  sessionId: Joi.string().required(),
});

const chatSchema = Joi.object({
  sessionId: Joi.string().required(),
  message: Joi.string().required(),
});

async function requireSession(sessionId) {
  const sess = await getSession(sessionId);
  if (!sess) throw new AppError('Session not found or expired.', 404, 'SESSION_NOT_FOUND');
  return sess;
}

// ── POST /api/cleaning/start ──────────────────────────────────────────
router.post('/start', async (req, res, next) => {
  try {
    const { error, value } = startSchema.validate(req.body);
    if (error) throw new AppError(error.message, 400, 'VALIDATION_ERROR');

    const { sessionId, mode } = value;
    const sess = await requireSession(sessionId);

    await updateSession(sessionId, { mode, status: 'cleaning' });

    const result = await startCleaningGraph(sessionId, mode, sess.profilingReport);

    res.json(result);
  } catch (err) {
    if (err.response?.data?.detail) {
      return next(new AppError(err.response.data.detail, err.response.status || 400, 'ENGINE_ERROR'));
    }
    next(err);
  }
});

// ── POST /api/cleaning/resume ─────────────────────────────────────────
// Called after user approves / skips / overrides a step in Supervised Mode
router.post('/resume', async (req, res, next) => {
  try {
    const { error, value } = resumeSchema.validate(req.body);
    if (error) throw new AppError(error.message, 400, 'VALIDATION_ERROR');

    const { sessionId, action, overrides } = value;
    await requireSession(sessionId);

    const result = await resumeGraph(sessionId, { action, overrides });

    res.json(result);
  } catch (err) {
    if (err.response?.data?.detail) {
      return next(new AppError(err.response.data.detail, err.response.status || 400, 'ENGINE_ERROR'));
    }
    next(err);
  }
});

// ── GET /api/cleaning/status/:sessionId ───────────────────────────────
router.get('/status/:sessionId', async (req, res, next) => {
  try {
    const { sessionId } = req.params;
    await requireSession(sessionId);

    const status = await getGraphStatus(sessionId);
    res.json(status);
  } catch (err) {
    if (err.response?.data?.detail) {
      return next(new AppError(err.response.data.detail, err.response.status || 400, 'ENGINE_ERROR'));
    }
    next(err);
  }
});

// ── POST /api/cleaning/undo ──────────────────────────────────────────
router.post('/undo', async (req, res, next) => {
  try {
    const { error, value } = undoRedoSchema.validate(req.body);
    if (error) throw new AppError(error.message, 400, 'VALIDATION_ERROR');

    await requireSession(value.sessionId);
    const result = await undoStep(value.sessionId);
    res.json(result);
  } catch (err) {
    if (err.response?.data?.detail) {
      return next(new AppError(err.response.data.detail, err.response.status || 400, 'ENGINE_ERROR'));
    }
    next(err);
  }
});

// ── POST /api/cleaning/redo ──────────────────────────────────────────
router.post('/redo', async (req, res, next) => {
  try {
    const { error, value } = undoRedoSchema.validate(req.body);
    if (error) throw new AppError(error.message, 400, 'VALIDATION_ERROR');

    await requireSession(value.sessionId);
    const result = await redoStep(value.sessionId);
    res.json(result);
  } catch (err) {
    if (err.response?.data?.detail) {
      return next(new AppError(err.response.data.detail, err.response.status || 400, 'ENGINE_ERROR'));
    }
    next(err);
  }
});

// ── GET /api/cleaning/preview/:sessionId ─────────────────────────────
router.get('/preview/:sessionId', async (req, res, next) => {
  try {
    const { sessionId } = req.params;
    await requireSession(sessionId);

    const { version, page, page_size } = req.query;
    const result = await getPreview(sessionId, version || 'current', page || 1, page_size || 50);
    res.json(result);
  } catch (err) {
    if (err.response?.data?.detail) {
      return next(new AppError(err.response.data.detail, err.response.status || 400, 'ENGINE_ERROR'));
    }
    next(err);
  }
});

// ── POST /api/cleaning/chat ──────────────────────────────────────────
router.post('/chat', async (req, res, next) => {
  try {
    const { error, value } = chatSchema.validate(req.body);
    if (error) throw new AppError(error.message, 400, 'VALIDATION_ERROR');

    await requireSession(value.sessionId);
    const result = await sendChatMessage(value.sessionId, value.message);
    res.json(result);
  } catch (err) {
    if (err.response?.data?.detail) {
      return next(new AppError(err.response.data.detail, err.response.status || 400, 'ENGINE_ERROR'));
    }
    next(err);
  }
});

// ── GET /api/cleaning/analytics/:sessionId ───────────────────────────
router.get('/analytics/:sessionId', async (req, res, next) => {
  try {
    const { sessionId } = req.params;
    await requireSession(sessionId);

    const result = await getAnalytics(sessionId);
    res.json(result);
  } catch (err) {
    if (err.response?.data?.detail) {
      return next(new AppError(err.response.data.detail, err.response.status || 400, 'ENGINE_ERROR'));
    }
    next(err);
  }
});

module.exports = router;
