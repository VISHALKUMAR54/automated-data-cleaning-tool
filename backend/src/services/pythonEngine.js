const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');

const ENGINE = () => process.env.PYTHON_ENGINE_URL || 'http://localhost:8000';

const client = axios.create({
  baseURL: ENGINE(),
  timeout: 120_000,
});

// ── File upload & validation (Gate 0) ─────────────────────────────────
async function uploadFile(filePath, originalName, sessionId) {
  const form = new FormData();
  form.append('file', fs.createReadStream(filePath), originalName);
  form.append('session_id', sessionId);

  const { data } = await client.post('/intake/upload', form, {
    headers: form.getHeaders(),
    maxContentLength: Infinity,
    maxBodyLength: Infinity,
  });
  return data; // { status, message, file_meta }
}

// ── Profiling ────────────────────────────────────────────────────────
async function runProfiling(sessionId) {
  const { data } = await client.post('/profiling/run', { session_id: sessionId });
  return data; // { profiling_report, summary, recommended_pipeline, quality_score }
}

// ── Graph control ─────────────────────────────────────────────────────
async function startCleaningGraph(sessionId, mode, profilingReport = {}) {
  const { data } = await client.post('/graph/start', { session_id: sessionId, mode, profiling_report: profilingReport });
  return data; // { status, message }
}

async function resumeGraph(sessionId, userDecision) {
  // userDecision: { action: 'approve'|'skip'|'override'|'finish_now', overrides?: {} }
  const { data } = await client.post('/graph/resume', {
    session_id: sessionId,
    user_decision: userDecision,
  });
  return data;
}

async function getGraphStatus(sessionId) {
  const { data } = await client.get(`/graph/status/${sessionId}`);
  return data;
}

// ── Undo / Redo ──────────────────────────────────────────────────────
async function undoStep(sessionId) {
  const { data } = await client.post('/session/undo', { session_id: sessionId });
  return data;
}

async function redoStep(sessionId) {
  const { data } = await client.post('/session/redo', { session_id: sessionId });
  return data;
}

// ── Chat ─────────────────────────────────────────────────────────────
async function sendChatMessage(sessionId, message) {
  const { data } = await client.post('/chat', { session_id: sessionId, message });
  return data;
}

// ── Preview ──────────────────────────────────────────────────────────
async function getPreview(sessionId, version, page, pageSize) {
  const { data } = await client.get(`/dataset/preview/${sessionId}`, {
    params: { version, page, page_size: pageSize },
  });
  return data;
}

// ── Analytics ────────────────────────────────────────────────────────
async function getAnalytics(sessionId) {
  const { data } = await client.get(`/dataset/analytics/${sessionId}`);
  return data;
}

// ── Export ────────────────────────────────────────────────────────────
async function exportDataset(sessionId, format) {
  const response = await client.get(`/export/dataset/${sessionId}`, {
    params: { format },
    responseType: 'stream',
  });
  return response;
}

async function exportPipeline(sessionId) {
  const { data } = await client.get(`/export/pipeline/${sessionId}`);
  return data;
}

async function exportReport(sessionId) {
  const response = await client.get(`/export/report/${sessionId}`, {
    responseType: 'stream',
  });
  return response;
}

module.exports = {
  uploadFile,
  runProfiling,
  startCleaningGraph,
  resumeGraph,
  getGraphStatus,
  undoStep,
  redoStep,
  sendChatMessage,
  getPreview,
  getAnalytics,
  exportDataset,
  exportPipeline,
  exportReport,
};
