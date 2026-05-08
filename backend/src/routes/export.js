const express = require('express');
const { AppError } = require('../middleware/errorHandler');
const { exportDataset, exportPipeline, exportReport } = require('../services/pythonEngine');
const { getSession } = require('../services/sessionService');

const router = express.Router();

async function requireSession(sessionId) {
  const sess = await getSession(sessionId);
  if (!sess) throw new AppError('Session not found or expired.', 404, 'SESSION_NOT_FOUND');
  return sess;
}

// ── GET /api/export/dataset/:sessionId ────────────────────────────────
router.get('/dataset/:sessionId', async (req, res, next) => {
  try {
    await requireSession(req.params.sessionId);
    const format = req.query.format || 'csv';

    const response = await exportDataset(req.params.sessionId, format);

    // Forward headers
    const contentType = response.headers['content-type'] || 'application/octet-stream';
    const contentDisposition = response.headers['content-disposition'] || `attachment; filename="cleaned_data.${format}"`;

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', contentDisposition);
    response.data.pipe(res);
  } catch (err) {
    if (err.response?.data?.detail) {
      return next(new AppError(err.response.data.detail, err.response.status || 400, 'ENGINE_ERROR'));
    }
    next(err);
  }
});

// ── GET /api/export/pipeline/:sessionId ───────────────────────────────
router.get('/pipeline/:sessionId', async (req, res, next) => {
  try {
    await requireSession(req.params.sessionId);
    const result = await exportPipeline(req.params.sessionId);
    res.json(result);
  } catch (err) {
    if (err.response?.data?.detail) {
      return next(new AppError(err.response.data.detail, err.response.status || 400, 'ENGINE_ERROR'));
    }
    next(err);
  }
});

// ── GET /api/export/report/:sessionId ─────────────────────────────────
router.get('/report/:sessionId', async (req, res, next) => {
  try {
    await requireSession(req.params.sessionId);
    const response = await exportReport(req.params.sessionId);

    const contentType = response.headers['content-type'] || 'application/pdf';
    const contentDisposition = response.headers['content-disposition'] || 'attachment; filename="cleaning_report.pdf"';

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', contentDisposition);
    response.data.pipe(res);
  } catch (err) {
    if (err.response?.data?.detail) {
      return next(new AppError(err.response.data.detail, err.response.status || 400, 'ENGINE_ERROR'));
    }
    next(err);
  }
});

module.exports = router;
