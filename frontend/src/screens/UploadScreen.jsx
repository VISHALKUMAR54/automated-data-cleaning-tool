import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Upload, AlertCircle, FileText, Sparkles } from 'lucide-react';
import { useStore } from '../store';
import { Navbar } from '../components/Navbar';
import * as api from '../api';
import { LoadingSpinner } from '../components/Loaders';

export function UploadScreen() {
  const navigate = useNavigate();
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [progress, setProgress] = useState('');

  const reset = useStore((s) => s.reset);
  const setSessionId = useStore((s) => s.setSessionId);
  const setCurrentFile = useStore((s) => s.setCurrentFile);
  const setFileMeta = useStore((s) => s.setFileMeta);
  const setProfilingReport = useStore((s) => s.setProfilingReport);
  const setSummary = useStore((s) => s.setSummary);
  const setOverallConfidence = useStore((s) => s.setOverallConfidence);
  const setRecommendedPipeline = useStore((s) => s.setRecommendedPipeline);
  const setQualityScores = useStore((s) => s.setQualityScores);

  // Clear previous session data when landing on upload page
  useEffect(() => {
    reset();
  }, []);

  const handleFile = async (file) => {
    if (!file) return;

    const validTypes = [
      'text/csv',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
    ];
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!validTypes.includes(file.type) && !['csv', 'xlsx', 'xls', 'tsv'].includes(ext)) {
      setError('Please upload a CSV or Excel file.');
      return;
    }

    if (file.size > 100 * 1024 * 1024) {
      setError('File size must be less than 100 MB.');
      return;
    }

    setError(null);
    setLoading(true);
    setProgress('Uploading file...');

    try {
      setProgress('Uploading & running 11 profiling tools...');
      const data = await api.uploadFile(file);

      // Map backend response → store (backend uses camelCase)
      setCurrentFile(file.name);
      setSessionId(data.sessionId);
      setFileMeta(data.fileMeta);
      setProfilingReport(data.profilingReport);
      
      // Parse summary — handle case where backend returns raw JSON string
      let summaryText = data.summary;
      let confidence = data.overallConfidence;
      let pipeline = data.recommendedPipeline || [];
      
      if (typeof summaryText === 'string' && summaryText.startsWith('{')) {
        try {
          const parsed = JSON.parse(summaryText);
          summaryText = parsed.summary || summaryText;
          if (!confidence || confidence === 'Unknown') confidence = parsed.overall_confidence || confidence;
          if ((!pipeline || pipeline.length === 0) && parsed.recommended_pipeline) pipeline = parsed.recommended_pipeline;
        } catch { /* keep original values */ }
      }
      
      setSummary(summaryText);
      setOverallConfidence(confidence);
      setRecommendedPipeline(pipeline);
      setQualityScores(data.qualityScoreBefore, null);

      navigate('/profiling');
    } catch (err) {
      console.error('Upload error:', err);
      const msg = err.response?.data?.error || err.response?.data?.detail || 'Failed to upload file. Check that the backend is running.';
      setError(msg);
    } finally {
      setLoading(false);
      setProgress('');
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    handleFile(file);
  };

  return (
    <div className="min-h-screen">
      <Navbar />

      <div className="flex items-center justify-center px-6 py-16 min-h-[calc(100vh-64px)]">
        <motion.div
          className="w-full max-w-2xl"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          {/* Heading */}
          <div className="text-center mb-12">
            <motion.div
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-cyber-accent/10 border border-cyber-accent/20 mb-6"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.1 }}
            >
              <Sparkles className="w-4 h-4 text-cyber-accent" />
              <span className="text-sm text-cyber-accent font-medium">Step 1 of 6</span>
            </motion.div>
            <motion.h1
              className="text-4xl md:text-5xl font-display font-bold mb-3"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.15 }}
            >
              Upload Your <span className="gradient-text">Dataset</span>
            </motion.h1>
            <motion.p
              className="text-cyber-text-dim text-lg"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.2 }}
            >
              Drop your file and we'll handle the rest
            </motion.p>
          </div>

          {/* Upload zone */}
          <motion.div
            className={`relative rounded-2xl border-2 border-dashed p-16 text-center transition-all duration-300 cursor-pointer backdrop-blur-md ${
              dragging
                ? 'border-cyber-accent bg-cyber-accent/5 shadow-[0_0_40px_rgba(0,212,255,0.15)]'
                : 'border-cyber-border hover:border-cyber-accent/50 bg-cyber-card/40'
            }`}
            onDragEnter={() => setDragging(true)}
            onDragLeave={() => setDragging(false)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25 }}
          >
            {loading ? (
              <div className="flex flex-col items-center gap-5">
                <LoadingSpinner />
                <div>
                  <p className="text-cyber-text font-medium mb-1">{progress}</p>
                  <p className="text-sm text-cyber-text-dim">This takes 5-10 seconds</p>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-5">
                <motion.div
                  animate={{ scale: dragging ? 1.15 : 1, y: dragging ? -5 : 0 }}
                  transition={{ type: 'spring', stiffness: 300 }}
                >
                  <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-cyan-500/10 to-emerald-500/10 border border-cyber-border flex items-center justify-center">
                    <Upload className="w-8 h-8 text-cyber-accent" />
                  </div>
                </motion.div>
                <div>
                  <p className="text-lg font-semibold text-cyber-text mb-1">
                    Drag and drop your file here
                  </p>
                  <p className="text-sm text-cyber-text-dim mb-5">or click to browse</p>
                </div>
                <label className="px-8 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 text-white font-medium cursor-pointer hover:shadow-[0_0_20px_rgba(0,212,255,0.4)] transition-all">
                  Browse Files
                  <input
                    type="file"
                    onChange={(e) => handleFile(e.target.files[0])}
                    className="hidden"
                    accept=".csv,.xlsx,.xls,.tsv"
                  />
                </label>
                <div className="flex items-center gap-4 text-xs text-cyber-text-dim mt-2">
                  <span className="flex items-center gap-1"><FileText className="w-3 h-3" /> CSV, Excel, TSV</span>
                  <span>•</span>
                  <span>Max 100 MB</span>
                </div>
              </div>
            )}
          </motion.div>

          {/* Error */}
          {error && (
            <motion.div
              className="mt-6 p-4 bg-red-900/20 border border-red-700/30 rounded-xl flex items-start gap-3"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-red-300">{error}</p>
            </motion.div>
          )}
        </motion.div>
      </div>
    </div>
  );
}
