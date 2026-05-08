import { useState } from 'react';
import { motion } from 'framer-motion';
import { Save, Upload, Trash2, Play } from 'lucide-react';
import { Card } from './Card';
import * as api from '../api';

export function PipelineManager() {
  const [pipelines, setPipelines] = useState([]);
  const [showSave, setShowSave] = useState(false);
  const [newPipelineName, setNewPipelineName] = useState('');
  const [newPipelineDesc, setNewPipelineDesc] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLoadPipelines = async () => {
    try {
      setLoading(true);
      const data = await api.listPipelines();
      setPipelines(data.pipelines || []);
    } catch (error) {
      console.error('Failed to load pipelines:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSavePipeline = async () => {
    if (!newPipelineName.trim()) return;

    try {
      setLoading(true);
      await api.savePipeline(newPipelineName, newPipelineDesc, []);
      setNewPipelineName('');
      setNewPipelineDesc('');
      setShowSave(false);
      handleLoadPipelines();
    } catch (error) {
      console.error('Failed to save pipeline:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDeletePipeline = async (pipelineId) => {
    try {
      await api.deletePipeline(pipelineId);
      setPipelines(pipelines.filter((p) => p.id !== pipelineId));
    } catch (error) {
      console.error('Failed to delete pipeline:', error);
    }
  };

  return (
    <Card>
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-xl font-display font-bold">Pipeline Manager</h3>
        <div className="flex gap-2">
          <button
            onClick={handleLoadPipelines}
            disabled={loading}
            className="px-4 py-2 bg-cyber-border text-cyber-text rounded-lg hover:bg-cyber-accent hover:text-cyber-dark transition-all disabled:opacity-50"
          >
            <Upload className="w-4 h-4 inline mr-2" />
            Load
          </button>
          <button
            onClick={() => setShowSave(!showSave)}
            className="px-4 py-2 bg-cyber-accent text-cyber-dark rounded-lg hover:shadow-glow transition-all"
          >
            <Save className="w-4 h-4 inline mr-2" />
            Save
          </button>
        </div>
      </div>

      {showSave && (
        <motion.div
          className="mb-6 p-4 bg-cyber-border/30 rounded-lg"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
        >
          <input
            type="text"
            value={newPipelineName}
            onChange={(e) => setNewPipelineName(e.target.value)}
            placeholder="Pipeline name..."
            className="w-full mb-2 px-3 py-2 bg-cyber-darker border border-cyber-border rounded-lg text-cyber-text"
          />
          <textarea
            value={newPipelineDesc}
            onChange={(e) => setNewPipelineDesc(e.target.value)}
            placeholder="Description..."
            className="w-full mb-2 px-3 py-2 bg-cyber-darker border border-cyber-border rounded-lg text-cyber-text"
            rows="2"
          />
          <button
            onClick={handleSavePipeline}
            disabled={loading}
            className="w-full py-2 bg-cyber-accent text-cyber-dark rounded-lg hover:shadow-glow transition-all disabled:opacity-50"
          >
            Save Pipeline
          </button>
        </motion.div>
      )}

      <div className="space-y-2">
        {pipelines.map((pipeline) => (
          <motion.div
            key={pipeline.id}
            className="flex items-center justify-between p-4 bg-cyber-border/20 rounded-lg hover:bg-cyber-border/40 transition-colors"
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
          >
            <div className="flex-1">
              <p className="font-medium text-cyber-accent">{pipeline.name}</p>
              <p className="text-sm text-cyber-text-dim">{pipeline.description}</p>
            </div>
            <div className="flex gap-2">
              <button className="p-2 hover:bg-cyber-border rounded transition-colors">
                <Play className="w-4 h-4 text-green-400" />
              </button>
              <button
                onClick={() => handleDeletePipeline(pipeline.id)}
                className="p-2 hover:bg-cyber-border rounded transition-colors"
              >
                <Trash2 className="w-4 h-4 text-red-400" />
              </button>
            </div>
          </motion.div>
        ))}
      </div>
    </Card>
  );
}
