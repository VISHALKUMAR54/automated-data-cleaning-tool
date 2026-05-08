const express = require('express');
const Joi = require('joi');
const Pipeline = require('../models/Pipeline');
const { AppError } = require('../middleware/errorHandler');

const router = express.Router();

const pipelineSchema = Joi.object({
  name: Joi.string().required().max(100),
  description: Joi.string().allow('').max(500).default(''),
  steps: Joi.array().items(Joi.object()).required(),
});

// ── POST /api/pipeline ───────────────────────────────────────────────
router.post('/', async (req, res, next) => {
  try {
    const { error, value } = pipelineSchema.validate(req.body);
    if (error) throw new AppError(error.message, 400, 'VALIDATION_ERROR');

    const pipeline = await Pipeline.create(value);
    res.status(201).json(pipeline);
  } catch (err) {
    next(err);
  }
});

// ── GET /api/pipeline ────────────────────────────────────────────────
router.get('/', async (req, res, next) => {
  try {
    const pipelines = await Pipeline.find().sort({ createdAt: -1 }).lean();
    res.json(pipelines);
  } catch (err) {
    next(err);
  }
});

// ── GET /api/pipeline/:id ────────────────────────────────────────────
router.get('/:id', async (req, res, next) => {
  try {
    const pipeline = await Pipeline.findById(req.params.id).lean();
    if (!pipeline) throw new AppError('Pipeline not found.', 404, 'NOT_FOUND');
    res.json(pipeline);
  } catch (err) {
    next(err);
  }
});

// ── DELETE /api/pipeline/:id ─────────────────────────────────────────
router.delete('/:id', async (req, res, next) => {
  try {
    const result = await Pipeline.findByIdAndDelete(req.params.id);
    if (!result) throw new AppError('Pipeline not found.', 404, 'NOT_FOUND');
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
