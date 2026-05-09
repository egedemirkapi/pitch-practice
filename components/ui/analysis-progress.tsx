'use client'

import { motion } from 'framer-motion'

interface AnalysisProgressProps {
  stage: 'expert_analysis' | 'vision' | 'images' | 'facts' | 'complete' | 'error'
  progress: number // 0-100
  current?: number
  total?: number
  message: string
}

const stageLabels = {
  expert_analysis: 'Expert Analysis',
  vision: 'Vision Analysis',
  images: 'Image Suggestions',
  facts: 'Fact-Checking',
  complete: 'Complete',
  error: 'Error'
}

const stageColors = {
  expert_analysis: 'from-blue-500 to-cyan-500',
  vision: 'from-purple-500 to-pink-500',
  images: 'from-green-500 to-emerald-500',
  facts: 'from-orange-500 to-yellow-500',
  complete: 'from-emerald-500 to-green-500',
  error: 'from-red-500 to-rose-500'
}

export default function AnalysisProgress({
  stage,
  progress,
  current,
  total,
  message
}: AnalysisProgressProps) {
  const stageLabel = stageLabels[stage] || 'Processing'
  const colorGradient = stageColors[stage] || 'from-gray-500 to-gray-600'

  return (
    <div className="w-full max-w-2xl mx-auto space-y-4 p-6 bg-gradient-to-br from-gray-900/50 to-gray-800/30 backdrop-blur-sm rounded-2xl border border-gray-700/50">
      {/* Stage Indicators */}
      <div className="flex items-center justify-between gap-2 mb-6">
        {(['expert_analysis', 'vision', 'images', 'facts'] as const).map((s, idx) => {
          const isActive = s === stage
          const isComplete = ['expert_analysis', 'vision', 'images', 'facts'].indexOf(stage) > idx

          return (
            <div key={s} className="flex items-center gap-2 flex-1">
              <motion.div
                initial={{ scale: 0.8 }}
                animate={{
                  scale: isActive ? 1.1 : 1,
                  backgroundColor: isComplete ? '#10b981' : isActive ? '#3b82f6' : '#374151'
                }}
                className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${
                  isComplete ? 'text-white' : isActive ? 'text-white' : 'text-gray-500'
                }`}
              >
                {isComplete ? '✓' : idx + 1}
              </motion.div>
              {idx < 3 && (
                <div className={`flex-1 h-1 rounded-full ${
                  isComplete ? 'bg-emerald-500' : 'bg-gray-700'
                }`} />
              )}
            </div>
          )
        })}
      </div>

      {/* Current Stage Label */}
      <div className="text-center space-y-2">
        <motion.h3
          key={stageLabel}
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-xl font-bold text-white"
        >
          {stageLabel}
        </motion.h3>
        <motion.p
          key={message}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="text-sm text-gray-400"
        >
          {message}
        </motion.p>
        {current !== undefined && total !== undefined && (
          <p className="text-xs text-gray-500">
            {current} of {total}
          </p>
        )}
      </div>

      {/* Progress Bar */}
      <div className="relative w-full h-3 bg-gray-800 rounded-full overflow-hidden">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${progress}%` }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
          className={`h-full bg-gradient-to-r ${colorGradient} relative`}
        >
          {/* Animated shimmer effect */}
          <motion.div
            animate={{
              x: ['-100%', '100%']
            }}
            transition={{
              duration: 1.5,
              repeat: Infinity,
              ease: 'linear'
            }}
            className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent"
          />
        </motion.div>
      </div>

      {/* Progress Percentage */}
      <div className="flex items-center justify-between text-sm">
        <span className="text-gray-400">
          {Math.round(progress)}% complete
        </span>
        {stage === 'expert_analysis' && progress < 30 && (
          <span className="text-xs text-yellow-500 animate-pulse">
            ⏱️ Analysis may take 1-3 minutes for large decks
          </span>
        )}
      </div>

      {/* Pulse Animation for Active Processing */}
      {progress < 100 && stage !== 'error' && (
        <div className="flex items-center justify-center gap-2 mt-4">
          <div className="flex gap-1">
            {[0, 1, 2].map((i) => (
              <motion.div
                key={i}
                animate={{
                  scale: [1, 1.2, 1],
                  opacity: [0.3, 1, 0.3]
                }}
                transition={{
                  duration: 1,
                  repeat: Infinity,
                  delay: i * 0.2
                }}
                className="w-2 h-2 bg-blue-500 rounded-full"
              />
            ))}
          </div>
          <span className="text-xs text-gray-500">Processing...</span>
        </div>
      )}
    </div>
  )
}
