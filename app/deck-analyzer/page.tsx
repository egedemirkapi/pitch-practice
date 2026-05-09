'use client'

import { useState, useEffect, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useUser } from '@clerk/nextjs'
import AnalysisProgress from '@/components/ui/analysis-progress'

interface WeaknessDetail {
  issue: string
  why_it_matters: string
  example: string
  what_to_say_instead: string
}

interface RedFlagDetail {
  flag: string
  investor_impact: string
  how_to_fix: string
}

interface ActionItem {
  priority: 'critical' | 'high' | 'medium'
  action: string
  why: string
  example: string
  what_to_say_instead: string
}

interface VisionAnalysis {
  visual_hierarchy_score: number
  readability_score: number
  has_images: boolean
  image_quality: 'none' | 'poor' | 'stock' | 'professional' | 'custom'
  chart_quality?: 'none' | 'poor' | 'good' | 'excellent'
  data_visualization_issues: string[]
  text_density: 'sparse' | 'optimal' | 'dense' | 'wall-of-text'
  font_consistency: 'consistent' | 'mixed' | 'chaotic'
  specific_visual_issues: string[]
  recommendations: string[]
}

interface FactCheck {
  claim: string
  slide_number: number
  verification_status: 'verified' | 'questionable' | 'unverifiable' | 'false'
  sources: string[]
  fact_check_notes: string
  suggested_correction?: string
}

interface ImageSuggestion {
  trigger_reason: 'no_image' | 'poor_quality_image' | 'enhances_message'
  relevance_score: number
  search_query: string
  why_images_matter?: string
  image_types?: string[]
  suggested_images: Array<{
    url: string
    thumbnail_url: string
    photographer: string
    photographer_url: string
    description: string
  }>
}

interface SpeakerNotes {
  opening_line: string
  key_talking_points: string[]
  what_to_emphasize: string
  investor_hook: string
  avoid_saying: string
  time_guideline: string
}

interface VisualGuidance {
  should_have: string
  design_principles: string
  common_mistakes: string
  example_done_right: string
}

interface SlideAnalysis {
  slide_number: number
  slide_title: string
  first_impression: string
  rating: 'excellent' | 'good' | 'okay' | 'weak' | 'critical'
  strengths: string[]
  weaknesses: WeaknessDetail[] | string[]  // Support both old and new format
  red_flags: RedFlagDetail[] | string[]  // Support both old and new format
  action_items: ActionItem[]
  design_feedback?: {
    visual_hierarchy: string
    readability: string
    specific_fixes: string[]
  }
  speaker_notes?: SpeakerNotes
  visual_guidance?: VisualGuidance
  vision_analysis?: VisionAnalysis
  fact_checks?: FactCheck[]
  image_suggestions?: ImageSuggestion
}

interface DeckSlide {
  slide_number: number
  slide_title: string | null
  extracted_text: string
  key_points: string[]
  slide_image_url?: string
}

function DeckAnalyzerContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const deckId = searchParams.get('deckId')
  const { user } = useUser()

  const [loading, setLoading] = useState(false)
  const [analysis, setAnalysis] = useState<{ slides?: SlideAnalysis[] } | null>(null)
  const [deckSlides, setDeckSlides] = useState<DeckSlide[]>([])
  const [error, setError] = useState('')
  const [selectedSlide, setSelectedSlide] = useState<number>(0)
  const [viewMode, setViewMode] = useState<'list' | 'presentation'>('presentation')
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 })
  const [progress, setProgress] = useState<{
    stage: 'expert_analysis' | 'vision' | 'images' | 'facts' | 'complete' | 'error'
    progress: number
    current: number
    total: number
    message: string
  }>({
    stage: 'expert_analysis',
    progress: 0,
    current: 0,
    total: 0,
    message: ''
  })

  // Mouse tracking for glow effect
  useEffect(() => {
    const handleMouse = (e: MouseEvent) => {
      setMousePos({ x: e.clientX, y: e.clientY })
    }
    window.addEventListener('mousemove', handleMouse)
    return () => window.removeEventListener('mousemove', handleMouse)
  }, [])

  useEffect(() => {
    if (deckId && viewMode === 'presentation') {
      fetchDeckSlides()
    }
  }, [deckId, viewMode])

  const fetchDeckSlides = async () => {
    try {
      const response = await fetch(`/api/deck/${deckId}/slides-with-feedback`)

      if (!response.ok) {
        throw new Error(`Failed to fetch slides: ${response.status}`)
      }

      const data = await response.json()

      if (!data.slides || data.slides.length === 0) {
        console.warn('[Deck Analyzer] No slides returned from API')
        setError('No slides found. Please re-upload your deck.')
        return
      }

      setDeckSlides(data.slides)
      console.log(`[Deck Analyzer] Loaded ${data.slides.length} slides`)

      // Check if images are missing
      const missingImages = data.slides.filter((s: any) => !s.slide_image_url).length
      if (missingImages > 0) {
        console.warn(`[Deck Analyzer] ${missingImages} slides missing images - showing text fallback`)
      }

    } catch (err: any) {
      console.error('[Deck Analyzer] Failed to fetch deck slides:', err)
      setError(`Could not load slides: ${err.message}. Please refresh the page.`)
    }
  }

  const runAnalysis = async () => {
    if (!deckId) {
      setError('No deck selected')
      return
    }

    // CRITICAL: Fetch slides FIRST so user can see them during analysis
    // This eliminates the blank screen problem
    await fetchDeckSlides()

    // Switch to presentation view immediately to show slides
    setViewMode('presentation')

    setLoading(true)
    setError('')
    setProgress({
      stage: 'expert_analysis',
      progress: 0,
      current: 0,
      total: 0,
      message: 'Starting analysis...'
    })

    try {
      // Use fetch to initiate the POST request and get the stream
      const response = await fetch(`/api/deck/${deckId}/analyze-slides-stream`, {
        method: 'POST',
      })

      if (!response.ok) {
        throw new Error('Failed to start analysis')
      }

      if (!response.body) {
        throw new Error('No response stream')
      }

      // Read the stream
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        // Decode the chunk and add to buffer
        buffer += decoder.decode(value, { stream: true })

        // Process complete lines
        const lines = buffer.split('\n')
        buffer = lines.pop() || '' // Keep incomplete line in buffer

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6))

              // Check if it's a progress event
              if (data.stage) {
                setProgress({
                  stage: data.stage,
                  progress: data.progress,
                  current: data.current,
                  total: data.total,
                  message: data.message
                })

                // Handle error stage
                if (data.stage === 'error') {
                  setError(data.message)
                  setLoading(false)
                  return
                }
              }

              // Check if it's the final analysis data
              if (data.type === 'analysis') {
                setAnalysis(data.data)
                if (data.data?.slides?.length > 0) {
                  setSelectedSlide(0)
                  await fetchDeckSlides()
                }
              }
            } catch (parseErr) {
              console.error('Failed to parse SSE data:', parseErr)
            }
          }
        }
      }

      setLoading(false)
    } catch (err: any) {
      setError(err.message || 'Failed to analyze deck')
      setLoading(false)
    }
  }

  const getRatingColor = (rating: string) => {
    switch (rating) {
      case 'excellent': return 'text-green-400 border-green-400/20'
      case 'good': return 'text-blue-400 border-blue-400/20'
      case 'okay': return 'text-yellow-400 border-yellow-400/20'
      case 'weak': return 'text-orange-500 border-orange-500/20'
      case 'critical': return 'text-red-400 border-red-400/20'
      default: return 'text-gray-400 border-gray-400/20'
    }
  }

  const getPriorityBadge = (priority: string) => {
    switch (priority) {
      case 'critical': return 'bg-red-500/20 text-red-400 border border-red-500/30'
      case 'high': return 'bg-orange-500/20 text-orange-400 border border-orange-500/30'
      case 'medium': return 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30'
      default: return 'bg-gray-500/20 text-gray-400 border border-gray-500/30'
    }
  }

  const currentSlide = deckSlides[selectedSlide]
  const currentAnalysis = analysis?.slides?.[selectedSlide]

  if (!deckId) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center">
        <div className="text-center">
          <p className="text-xl text-red-400">No deck selected</p>
          <button
            onClick={() => router.push('/dashboard')}
            className="mt-4 px-6 py-2 bg-orange-500 hover:bg-orange-400 text-black rounded-lg font-medium transition-colors"
          >
            Go to Dashboard
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white">
      {/* Mouse-follow glow effect */}
      <div className="fixed inset-0 pointer-events-none">
        <div
          className="absolute w-96 h-96 bg-orange-500/10 rounded-full blur-3xl"
          style={{
            left: `${mousePos.x - 192}px`,
            top: `${mousePos.y - 192}px`,
            transition: 'all 0.3s ease-out'
          }}
        />
      </div>

      {/* PRESENTATION VIEW - Slide-show layout (65% slide, 35% analysis) */}
      {analysis && viewMode === 'presentation' && analysis.slides ? (
        <div className="flex h-screen">
          {/* LEFT: Slide Display (65%) */}
          <div className="w-[65%] border-r border-white/10 relative">
            <div className="absolute inset-0 flex items-center justify-center p-12">
              {currentSlide?.slide_image_url ? (
                <img
                  src={currentSlide.slide_image_url}
                  alt={`Slide ${currentSlide.slide_number}`}
                  className="max-w-full max-h-full object-contain"
                />
              ) : (
                <div className="w-full h-full bg-black/40 border border-white/10 rounded-lg p-8 overflow-auto">
                  <h2 className="text-3xl font-bold mb-4">{currentSlide?.slide_title || 'Untitled'}</h2>
                  <div className="text-lg whitespace-pre-wrap text-gray-300">{currentSlide?.extracted_text}</div>
                  {currentSlide?.key_points && currentSlide.key_points.length > 0 && (
                    <ul className="mt-6 space-y-2">
                      {currentSlide.key_points.map((point, idx) => (
                        <li key={idx} className="flex items-start gap-3">
                          <span className="text-orange-500 mt-1">•</span>
                          <span className="text-gray-300">{point}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {/* Slide navigation overlay */}
            <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex gap-3 z-10">
              <button
                onClick={() => setSelectedSlide(Math.max(0, selectedSlide - 1))}
                disabled={selectedSlide === 0}
                className="px-4 py-2 bg-white/10 border border-white/20 hover:border-orange-500 text-white rounded transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
              >
                Previous
              </button>
              <span className="px-4 py-2 text-gray-400 font-mono">
                {selectedSlide + 1} / {deckSlides.length}
              </span>
              <button
                onClick={() => setSelectedSlide(Math.min(deckSlides.length - 1, selectedSlide + 1))}
                disabled={selectedSlide === deckSlides.length - 1}
                className="px-4 py-2 bg-white/10 border border-white/20 hover:border-orange-500 text-white rounded transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>

            {/* View mode toggle - top right */}
            <div className="absolute top-6 right-6 z-10">
              <button
                onClick={() => setViewMode('list')}
                className="px-4 py-2 bg-white/10 border border-white/20 hover:border-orange-500 text-white text-sm rounded transition-colors"
              >
                List View
              </button>
            </div>
          </div>

          {/* RIGHT: Analysis Panel (35%) */}
          <div className="w-[35%] overflow-y-auto bg-[#0a0a0a]">
            <div className="p-6 space-y-6">
              {currentAnalysis && (
                <>
                  {/* Slide header with rating */}
                  <div className="border-b border-white/10 pb-4">
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="text-2xl font-bold">Slide {currentSlide?.slide_number || selectedSlide + 1}</h3>
                      <span className={`px-3 py-1 text-sm font-semibold uppercase tracking-wide ${getRatingColor(currentAnalysis.rating)}`}>
                        {currentAnalysis.rating}
                      </span>
                    </div>
                    <p className="text-sm text-gray-500">{currentSlide?.slide_title}</p>
                  </div>

                  {/* First Impression */}
                  <div className="bg-[#0a0a0a] border border-white/10 p-4">
                    <h4 className="font-semibold text-sm text-white mb-2 uppercase tracking-wide">First Impression</h4>
                    <p className="text-sm text-gray-400">{currentAnalysis.first_impression}</p>
                  </div>

                  {/* Speaker Notes - What to Say */}
                  {currentAnalysis.speaker_notes && (
                    <div className="bg-blue-500/5 border border-blue-500/20 p-4">
                      <h4 className="font-semibold text-sm text-blue-400 mb-3 uppercase tracking-wide flex items-center gap-2">
                        <span>🎤</span> What to Say
                      </h4>

                      {/* Opening Line */}
                      <div className="mb-3">
                        <p className="text-xs text-blue-400/70 mb-1 uppercase tracking-wide">Opening</p>
                        <p className="text-sm text-white font-medium italic">"{currentAnalysis.speaker_notes.opening_line}"</p>
                      </div>

                      {/* Key Talking Points */}
                      <div className="mb-3">
                        <p className="text-xs text-blue-400/70 mb-1 uppercase tracking-wide">Key Points</p>
                        <ul className="space-y-1">
                          {currentAnalysis.speaker_notes.key_talking_points.map((point, idx) => (
                            <li key={idx} className="text-sm text-gray-300 flex items-start gap-2">
                              <span className="text-blue-400 mt-0.5">{idx + 1}.</span>
                              <span>{point}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {/* What to Emphasize */}
                      <div className="mb-3 bg-blue-500/10 p-2 rounded">
                        <p className="text-xs text-blue-400 mb-1 font-semibold">💡 Emphasize:</p>
                        <p className="text-xs text-gray-300">{currentAnalysis.speaker_notes.what_to_emphasize}</p>
                      </div>

                      {/* Investor Hook */}
                      <div className="mb-3 bg-green-500/10 p-2 rounded">
                        <p className="text-xs text-green-400 mb-1 font-semibold">🎯 Investor Hook:</p>
                        <p className="text-xs text-gray-300">{currentAnalysis.speaker_notes.investor_hook}</p>
                      </div>

                      {/* Avoid Saying */}
                      <div className="mb-2 bg-yellow-500/10 p-2 rounded">
                        <p className="text-xs text-yellow-400 mb-1 font-semibold">⚠️ Avoid:</p>
                        <p className="text-xs text-gray-300">{currentAnalysis.speaker_notes.avoid_saying}</p>
                      </div>

                      {/* Time Guideline */}
                      <div className="text-right">
                        <span className="text-xs text-gray-500">⏱️ {currentAnalysis.speaker_notes.time_guideline}</span>
                      </div>
                    </div>
                  )}

                  {/* Strengths */}
                  {currentAnalysis.strengths && currentAnalysis.strengths.length > 0 && (
                    <div className="bg-green-500/5 border border-green-500/20 p-4">
                      <h4 className="font-semibold text-sm text-green-400 mb-3 uppercase tracking-wide">
                        Strengths
                      </h4>
                      <ul className="space-y-2">
                        {currentAnalysis.strengths.map((s, idx) => (
                          <li key={idx} className="text-sm text-gray-300 flex items-start gap-2">
                            <span className="text-green-400 mt-0.5">•</span>
                            <span>{s}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Weaknesses */}
                  {currentAnalysis.weaknesses && currentAnalysis.weaknesses.length > 0 && (
                    <div className="bg-yellow-500/5 border border-yellow-500/20 p-4">
                      <h4 className="font-semibold text-sm text-yellow-400 mb-3 uppercase tracking-wide">
                        Weaknesses
                      </h4>
                      <div className="space-y-3">
                        {currentAnalysis.weaknesses.map((w, idx) => (
                          <div key={idx}>
                            {typeof w === 'string' ? (
                              <div className="text-sm text-gray-300 flex items-start gap-2">
                                <span className="text-yellow-400 mt-0.5">•</span>
                                <span>{w}</span>
                              </div>
                            ) : (
                              <div className="space-y-1">
                                <p className="text-sm text-white font-medium">{w.issue}</p>
                                <p className="text-xs text-gray-400">{w.why_it_matters}</p>
                                {w.example && (
                                  <p className="text-xs text-yellow-400 bg-yellow-500/10 p-2 rounded">
                                    Current: {w.example}
                                  </p>
                                )}
                                {w.what_to_say_instead && (
                                  <p className="text-xs text-green-400 bg-green-500/10 p-2 rounded">
                                    Better: {w.what_to_say_instead}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Red Flags */}
                  {currentAnalysis.red_flags && currentAnalysis.red_flags.length > 0 && (
                    <div className="bg-red-500/5 border border-red-500/20 p-4">
                      <h4 className="font-semibold text-sm text-red-400 mb-3 uppercase tracking-wide">
                        VC Red Flags
                      </h4>
                      <div className="space-y-3">
                        {currentAnalysis.red_flags.map((f, idx) => (
                          <div key={idx}>
                            {typeof f === 'string' ? (
                              <div className="text-sm text-gray-300 font-medium flex items-start gap-2">
                                <span className="text-red-400 mt-0.5">•</span>
                                <span>{f}</span>
                              </div>
                            ) : (
                              <div className="space-y-1">
                                <p className="text-sm text-white font-medium">{f.flag}</p>
                                <p className="text-xs text-gray-400"><span className="text-red-400 font-medium">Impact:</span> {f.investor_impact}</p>
                                <p className="text-xs text-green-400 bg-green-500/10 p-2 rounded">
                                  <span className="font-medium">Fix:</span> {f.how_to_fix}
                                </p>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Action Items */}
                  {currentAnalysis.action_items && currentAnalysis.action_items.length > 0 && (
                    <div className="bg-[#0a0a0a] border border-white/10 p-4">
                      <h4 className="font-semibold text-sm text-white mb-4 uppercase tracking-wide">Action Items</h4>
                      <div className="space-y-4">
                        {currentAnalysis.action_items.map((item, idx) => (
                          <div key={idx} className="border-l-2 border-orange-500 pl-3">
                            <div className="flex items-center gap-2 mb-2">
                              <span className={`px-2 py-0.5 text-xs font-semibold uppercase tracking-wide ${getPriorityBadge(item.priority)}`}>
                                {item.priority}
                              </span>
                            </div>
                            <p className="text-sm font-medium text-white mb-1">{item.action}</p>
                            <p className="text-xs text-gray-500">{item.why}</p>
                            {item.example && (
                              <p className="text-xs text-orange-400 bg-orange-500/10 p-2 rounded mt-2">
                                Current: {item.example}
                              </p>
                            )}
                            {item.what_to_say_instead && (
                              <p className="text-xs text-green-400 bg-green-500/10 p-2 rounded mt-2">
                                Better: {item.what_to_say_instead}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Design Feedback */}
                  {currentAnalysis.design_feedback && (
                    <div className="bg-purple-500/5 border border-purple-500/20 p-4">
                      <h4 className="font-semibold text-sm text-purple-400 mb-3 uppercase tracking-wide">Design Feedback</h4>
                      <div className="space-y-2 text-sm text-gray-300">
                        <p><span className="text-purple-400 font-medium">Visual Hierarchy:</span> {currentAnalysis.design_feedback.visual_hierarchy}</p>
                        <p><span className="text-purple-400 font-medium">Readability:</span> {currentAnalysis.design_feedback.readability}</p>
                        {currentAnalysis.design_feedback.specific_fixes && currentAnalysis.design_feedback.specific_fixes.length > 0 && (
                          <div className="mt-3">
                            <p className="text-purple-400 font-medium mb-1">Fixes:</p>
                            <ul className="space-y-1">
                              {currentAnalysis.design_feedback.specific_fixes.map((fix, idx) => (
                                <li key={idx} className="flex items-start gap-2">
                                  <span className="text-purple-400 mt-0.5">•</span>
                                  <span>{fix}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Visual Guidance */}
                  {currentAnalysis.visual_guidance && (
                    <div className="bg-indigo-500/5 border border-indigo-500/20 p-4">
                      <h4 className="font-semibold text-sm text-indigo-400 mb-3 uppercase tracking-wide flex items-center gap-2">
                        <span>🎨</span> Visual Guidance
                      </h4>

                      <div className="space-y-3 text-sm">
                        {/* Should Have */}
                        <div>
                          <p className="text-xs text-indigo-400 mb-1 font-semibold">What This Slide Needs:</p>
                          <p className="text-xs text-gray-300">{currentAnalysis.visual_guidance.should_have}</p>
                        </div>

                        {/* Design Principles */}
                        <div className="bg-indigo-500/10 p-2 rounded">
                          <p className="text-xs text-indigo-400 mb-1 font-semibold">Design Principles:</p>
                          <p className="text-xs text-gray-300">{currentAnalysis.visual_guidance.design_principles}</p>
                        </div>

                        {/* Common Mistakes */}
                        <div className="bg-red-500/10 p-2 rounded">
                          <p className="text-xs text-red-400 mb-1 font-semibold">❌ Common Mistakes:</p>
                          <p className="text-xs text-gray-300">{currentAnalysis.visual_guidance.common_mistakes}</p>
                        </div>

                        {/* Example Done Right */}
                        <div className="bg-green-500/10 p-2 rounded">
                          <p className="text-xs text-green-400 mb-1 font-semibold">✅ Example Done Right:</p>
                          <p className="text-xs text-gray-300">{currentAnalysis.visual_guidance.example_done_right}</p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Vision Analysis */}
                  {currentAnalysis.vision_analysis && (
                    <div className="bg-[#0a0a0a] border border-white/10 p-4">
                      <h4 className="font-semibold text-sm text-white mb-3 uppercase tracking-wide">Visual Quality</h4>

                      <div className="grid grid-cols-2 gap-3 mb-4">
                        <div>
                          <span className="text-xs text-gray-500">Hierarchy</span>
                          <p className="text-2xl font-bold text-orange-500">{currentAnalysis.vision_analysis.visual_hierarchy_score}/10</p>
                        </div>
                        <div>
                          <span className="text-xs text-gray-500">Readability</span>
                          <p className="text-2xl font-bold text-orange-500">{currentAnalysis.vision_analysis.readability_score}/10</p>
                        </div>
                      </div>

                      {currentAnalysis.vision_analysis.specific_visual_issues.length > 0 && (
                        <div className="space-y-1">
                          {currentAnalysis.vision_analysis.specific_visual_issues.map((issue, i) => (
                            <p key={i} className="text-xs text-gray-400 flex items-start gap-2">
                              <span className="text-orange-500 mt-0.5">•</span>
                              <span>{issue}</span>
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Fact Checks */}
                  {currentAnalysis.fact_checks && currentAnalysis.fact_checks.length > 0 && (
                    <div className="bg-[#0a0a0a] border border-white/10 p-4">
                      <h4 className="font-semibold text-sm text-white mb-3 uppercase tracking-wide">Fact Checks</h4>

                      <div className="space-y-3">
                        {currentAnalysis.fact_checks.map((check, i) => (
                          <div key={i} className={`p-3 border-l-2 ${
                            check.verification_status === 'verified' ? 'border-green-400 bg-green-400/5' :
                            check.verification_status === 'questionable' ? 'border-yellow-400 bg-yellow-400/5' :
                            check.verification_status === 'false' ? 'border-red-400 bg-red-400/5' :
                            'border-gray-600 bg-gray-600/5'
                          }`}>
                            <div className="flex items-start justify-between mb-1">
                              <p className="text-xs text-white font-medium">{check.claim}</p>
                              <span className={`text-[10px] px-1.5 py-0.5 rounded uppercase font-semibold ${
                                check.verification_status === 'verified' ? 'bg-green-400/20 text-green-400' :
                                check.verification_status === 'questionable' ? 'bg-yellow-400/20 text-yellow-400' :
                                check.verification_status === 'false' ? 'bg-red-400/20 text-red-400' :
                                'bg-gray-600/20 text-gray-400'
                              }`}>
                                {check.verification_status}
                              </span>
                            </div>
                            <p className="text-[10px] text-gray-400">{check.fact_check_notes}</p>
                            {check.sources.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-1">
                                {check.sources.map((source, j) => (
                                  <a key={j} href={source} target="_blank" rel="noopener noreferrer"
                                    className="text-[10px] text-orange-500 hover:text-orange-400 underline">
                                    Source {j + 1}
                                  </a>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Image Suggestions */}
                  {currentAnalysis.image_suggestions && currentAnalysis.image_suggestions.relevance_score >= 5 && (
                    <div className="bg-[#0a0a0a] border border-orange-500/30 p-4">
                      <div className="flex items-center justify-between mb-3">
                        <h4 className="font-semibold text-xs text-orange-500 uppercase tracking-wide">
                          🖼️ Suggested Images
                        </h4>
                        <span className="text-[10px] px-2 py-0.5 rounded bg-orange-500/20 text-orange-400">
                          {currentAnalysis.image_suggestions.relevance_score}/10
                        </span>
                      </div>

                      {/* AI Reasoning - Why Images Matter */}
                      {currentAnalysis.image_suggestions.why_images_matter && (
                        <div className="mb-3 bg-orange-500/10 p-2 rounded">
                          <p className="text-xs text-orange-400 mb-1 font-semibold">💡 Visual Strategy:</p>
                          <p className="text-xs text-gray-300">{currentAnalysis.image_suggestions.why_images_matter}</p>
                        </div>
                      )}

                      {/* Recommended Image Types */}
                      {currentAnalysis.image_suggestions.image_types && currentAnalysis.image_suggestions.image_types.length > 0 && (
                        <div className="mb-3">
                          <p className="text-xs text-orange-400/70 mb-1 uppercase tracking-wide">Recommended Types:</p>
                          <ul className="space-y-1">
                            {currentAnalysis.image_suggestions.image_types.map((type, idx) => (
                              <li key={idx} className="text-xs text-gray-300 flex items-start gap-2">
                                <span className="text-orange-400 mt-0.5">•</span>
                                <span>{type}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* Image Grid */}
                      <div className="grid grid-cols-2 gap-1.5">
                        {currentAnalysis.image_suggestions.suggested_images.slice(0, 4).map((img, i) => (
                          <div key={i} className="group relative border border-white/10 hover:border-orange-500/50 overflow-hidden rounded">
                            <img src={img.thumbnail_url} alt={img.description} className="w-full h-16 object-cover" />
                            <div className="absolute inset-0 bg-black/80 opacity-0 group-hover:opacity-100 transition p-1.5 flex flex-col justify-end">
                              <a href={img.url} target="_blank" rel="noopener noreferrer"
                                className="text-[9px] text-orange-500 hover:text-orange-400 truncate">
                                View full →
                              </a>
                              <span className="text-[8px] text-gray-400 truncate">by {img.photographer}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      ) : !analysis ? (
        /* Initial state - no analysis yet */
        <div className="relative z-10 py-8 px-6">
          <div className="max-w-7xl mx-auto">
            {/* Header */}
            <div className="mb-8">
              <h1 className="text-4xl font-bold mb-2">Deck Analyzer</h1>
              <p className="text-gray-400">
                Expert analysis trained on 1000+ funded decks. Get brutally honest feedback.
              </p>
            </div>

            <div className="bg-black/40 border border-white/10 rounded-2xl p-12 text-center">
              <div className="max-w-2xl mx-auto">
                <h2 className="text-2xl font-bold mb-4">Ready for Expert Feedback?</h2>
                <p className="text-gray-400 mb-6">
                  We will analyze every slide and give you specific, actionable recommendations based on what VCs actually fund.
                </p>
                <p className="text-sm text-gray-500 mb-8">
                  This analysis is HONEST. We will tell you what would make investors pass on your deck.
                </p>
                <button
                  onClick={runAnalysis}
                  disabled={loading}
                  className="px-8 py-4 bg-orange-500 hover:bg-orange-400 text-black rounded-lg font-semibold text-lg transition-colors disabled:opacity-50"
                >
                  {loading ? 'Analyzing Your Deck...' : 'Start Expert Analysis'}
                </button>

                {/* Progress Bar */}
                {loading && (
                  <div className="mt-8">
                    <AnalysisProgress
                      stage={progress.stage}
                      progress={progress.progress}
                      current={progress.current}
                      total={progress.total}
                      message={progress.message}
                    />
                  </div>
                )}
              </div>
            </div>

            {error && (
              <div className="mt-6 bg-red-500/10 border border-red-500/30 rounded-lg p-4">
                <p className="text-red-400">{error}</p>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* LIST VIEW - Original grid view */
        <div className="relative z-10 py-8 px-6">
          <div className="max-w-7xl mx-auto">
            {/* Header */}
            <div className="mb-8 flex items-center justify-between">
              <div>
                <h1 className="text-4xl font-bold mb-2">Deck Analyzer</h1>
                <p className="text-gray-400">
                  Expert analysis trained on 1000+ funded decks.
                </p>
              </div>
              <button
                onClick={() => setViewMode('presentation')}
                className="px-4 py-2 bg-orange-500 hover:bg-orange-400 text-black rounded-lg font-medium transition-colors"
              >
                Presentation View
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
              {/* Slide Navigation */}
              <div className="lg:col-span-1">
                <div className="bg-black/40 border border-white/10 rounded-xl p-4 sticky top-4">
                  <h3 className="font-semibold mb-4">Slides</h3>
                  <div className="space-y-2">
                    {analysis.slides?.map((slide, idx) => (
                      <button
                        key={idx}
                        onClick={() => setSelectedSlide(idx)}
                        className={`w-full text-left p-3 rounded-lg transition-colors ${
                          selectedSlide === idx
                            ? 'bg-orange-500/20 border border-orange-500/50'
                            : 'bg-white/5 hover:bg-white/10 border border-white/10'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-sm">Slide {slide.slide_number}</span>
                          <span className={`text-xs px-2 py-1 uppercase font-semibold ${getRatingColor(slide.rating)}`}>
                            {slide.rating}
                          </span>
                        </div>
                        <div className="text-xs text-gray-500 mt-1 truncate">{slide.slide_title}</div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Slide Analysis */}
              <div className="lg:col-span-3">
                {selectedSlide !== null && analysis.slides?.[selectedSlide] && (
                  <div className="space-y-6">
                    {(() => {
                      const slide = analysis.slides?.[selectedSlide]
                      return (
                        <>
                          {/* Slide Header */}
                          <div className="bg-black/40 border border-white/10 rounded-xl p-6">
                            <div className="flex items-start justify-between mb-4">
                              <div>
                                <h2 className="text-2xl font-bold">Slide {slide.slide_number}: {slide.slide_title}</h2>
                                <p className="text-gray-400 mt-2">{slide.first_impression}</p>
                              </div>
                              <span className={`px-4 py-2 text-sm font-semibold uppercase tracking-wide ${getRatingColor(slide.rating)}`}>
                                {slide.rating}
                              </span>
                            </div>
                          </div>

                          {/* Strengths */}
                          {slide.strengths && slide.strengths.length > 0 && (
                            <div className="bg-green-500/5 border border-green-500/20 rounded-xl p-6">
                              <h3 className="font-bold text-green-400 mb-3 text-lg">
                                Strengths
                              </h3>
                              <ul className="space-y-2">
                                {slide.strengths.map((strength, idx) => (
                                  <li key={idx} className="text-gray-300 flex items-start gap-2">
                                    <span className="text-green-400 mt-0.5">•</span>
                                    <span>{strength}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {/* Weaknesses */}
                          {slide.weaknesses && slide.weaknesses.length > 0 && (
                            <div className="bg-yellow-500/5 border border-yellow-500/20 rounded-xl p-6">
                              <h3 className="font-bold text-yellow-400 mb-3 text-lg">
                                Weaknesses
                              </h3>
                              <div className="space-y-4">
                                {slide.weaknesses.map((weakness, idx) => (
                                  <div key={idx}>
                                    {typeof weakness === 'string' ? (
                                      <div className="text-gray-300 flex items-start gap-2">
                                        <span className="text-yellow-400 mt-0.5">•</span>
                                        <span>{weakness}</span>
                                      </div>
                                    ) : (
                                      <div className="space-y-2">
                                        <p className="text-white font-medium">{weakness.issue}</p>
                                        <p className="text-sm text-gray-400">{weakness.why_it_matters}</p>
                                        {weakness.example && (
                                          <p className="text-sm text-yellow-400 bg-yellow-500/10 p-3 rounded">
                                            <span className="font-medium">Current:</span> {weakness.example}
                                          </p>
                                        )}
                                        {weakness.what_to_say_instead && (
                                          <p className="text-sm text-green-400 bg-green-500/10 p-3 rounded">
                                            <span className="font-medium">Better:</span> {weakness.what_to_say_instead}
                                          </p>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Red Flags */}
                          {slide.red_flags && slide.red_flags.length > 0 && (
                            <div className="bg-red-500/5 border border-red-500/20 rounded-xl p-6">
                              <h3 className="font-bold text-red-400 mb-3 text-lg">
                                VC Red Flags
                              </h3>
                              <div className="space-y-4">
                                {slide.red_flags.map((flag, idx) => (
                                  <div key={idx}>
                                    {typeof flag === 'string' ? (
                                      <div className="text-gray-300 font-medium flex items-start gap-2">
                                        <span className="text-red-400 mt-0.5">•</span>
                                        <span>{flag}</span>
                                      </div>
                                    ) : (
                                      <div className="space-y-2">
                                        <p className="text-white font-medium">{flag.flag}</p>
                                        <p className="text-sm text-gray-400">
                                          <span className="text-red-400 font-medium">Impact:</span> {flag.investor_impact}
                                        </p>
                                        <p className="text-sm text-green-400 bg-green-500/10 p-3 rounded">
                                          <span className="font-medium">Fix:</span> {flag.how_to_fix}
                                        </p>
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Action Items */}
                          {slide.action_items && slide.action_items.length > 0 && (
                            <div className="bg-black/40 border border-white/10 rounded-xl p-6">
                              <h3 className="font-bold text-white mb-4 text-xl">Action Items</h3>
                              <div className="space-y-4">
                                {slide.action_items.map((item, idx) => (
                                  <div key={idx} className="border-l-4 border-orange-500 pl-4 py-2">
                                    <div className="flex items-center gap-2 mb-2">
                                      <span className={`px-2 py-1 text-xs font-semibold uppercase tracking-wide ${getPriorityBadge(item.priority)}`}>
                                        {item.priority}
                                      </span>
                                      <h4 className="font-semibold text-white">{item.action}</h4>
                                    </div>
                                    <p className="text-sm text-gray-400 mb-1"><span className="text-gray-300 font-medium">Why:</span> {item.why}</p>
                                    {item.example && (
                                      <p className="text-sm text-orange-400 bg-orange-500/10 p-2 rounded mt-2">
                                        <span className="font-medium">Current:</span> {item.example}
                                      </p>
                                    )}
                                    {item.what_to_say_instead && (
                                      <p className="text-sm text-green-400 bg-green-500/10 p-2 rounded mt-2">
                                        <span className="font-medium">Better:</span> {item.what_to_say_instead}
                                      </p>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Design Feedback */}
                          {slide.design_feedback && (
                            <div className="bg-purple-500/5 border border-purple-500/20 rounded-xl p-6">
                              <h3 className="font-bold text-purple-400 mb-3 text-lg">Design Feedback</h3>
                              <div className="space-y-2 text-sm text-gray-300">
                                <p><span className="text-purple-400 font-medium">Visual Hierarchy:</span> {slide.design_feedback.visual_hierarchy}</p>
                                <p><span className="text-purple-400 font-medium">Readability:</span> {slide.design_feedback.readability}</p>
                                {slide.design_feedback.specific_fixes && slide.design_feedback.specific_fixes.length > 0 && (
                                  <div className="mt-3">
                                    <p className="text-purple-400 font-medium mb-2">Fixes:</p>
                                    <ul className="space-y-1">
                                      {slide.design_feedback.specific_fixes.map((fix, idx) => (
                                        <li key={idx} className="flex items-start gap-2">
                                          <span className="text-purple-400 mt-0.5">•</span>
                                          <span>{fix}</span>
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </>
                      )
                    })()}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default function DeckAnalyzerPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-16 w-16 border-4 border-orange-500 border-t-transparent mb-4"></div>
          <p className="text-xl font-semibold text-white">Loading analyzer...</p>
        </div>
      </div>
    }>
      <DeckAnalyzerContent />
    </Suspense>
  )
}
