const express = require('express');
const multer = require('multer');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const { AppError } = require('../middleware/errorHandler');
const { uploadFile, runProfiling } = require('../services/pythonEngine');
const { createSession, updateSession } = require('../services/sessionService');

const router = express.Router();

// Multer config — store in uploads/ with unique names
const storage = multer.diskStorage({
  destination: path.join(__dirname, '../../uploads'),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${uuidv4()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 100 * 1024 * 1024 }, // 100MB
  fileFilter: (req, file, cb) => {
    const allowed = ['.csv', '.xlsx', '.xls', '.tsv', '.json'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) cb(null, true);
    else cb(new AppError(`Unsupported file type: ${ext}`, 400, 'INVALID_FORMAT'));
  },
});

/**
 * POST /api/upload
 * Upload a file → creates session → sends to python-engine for validation → runs profiling.
 */
router.post('/', upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) throw new AppError('No file uploaded.', 400, 'NO_FILE');

    // 1. Create a new session
    const session = await createSession({
      originalFilename: req.file.originalname,
    });
    const sessionId = session.sessionId;

    // 2. Send file to python-engine for Gate 0 validation
    const uploadResult = await uploadFile(req.file.path, req.file.originalname, sessionId);

    // 3. Run profiling automatically
    const profilingResult = await runProfiling(sessionId);

    // 4. Update session with profiling data
    await updateSession(sessionId, {
      status: 'profiled',
      fileMeta: uploadResult.file_meta,
      profilingReport: profilingResult,
    });

    res.json({
      status: 'ok',
      sessionId,
      fileMeta: uploadResult.file_meta,
      profilingReport: profilingResult.profiling_report,
      summary: profilingResult.summary,
      overallConfidence: profilingResult.overall_confidence,
      recommendedPipeline: profilingResult.recommended_pipeline,
      qualityScoreBefore: profilingResult.quality_score,
    });
  } catch (err) {
    // If python-engine returned an error
    if (err.response?.data?.detail) {
      return next(new AppError(err.response.data.detail, err.response.status || 400, 'ENGINE_ERROR'));
    }
    next(err);
  }
});

module.exports = router;
