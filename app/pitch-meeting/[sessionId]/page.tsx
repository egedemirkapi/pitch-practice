'use client'

import { useEffect, useState, useRef } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useAuth } from '@clerk/nextjs'
import { AudioQueueManager } from '@/components/pitch/audio-queue-manager'
import { InvestorPanel } from '@/components/pitch/investor-panel'
import { TranscriptDisplay } from '@/components/pitch/transcript-display'
import { SlideViewer } from '@/components/pitch/slide-viewer'

interface InvestorProfile {
  id: string
  name: string
  personality_type: string
  voice_id: string
  avatar_url?: string
}

interface InvestorMessage {
  investorId: string
  investorName: string
  message: string
  audioUrl: string
  duration: number
  timestamp: number
  type: 'interruption' | 'question' | 'deliberation' | 'verdict'
}

enum MeetingPhase {
  PRE_MEETING = 'pre_meeting',
  PITCH = 'pitch',
  DELIBERATION = 'deliberation',
  VERDICT = 'verdict',
  ENDED = 'ended'
}

interface InvestorStatus {
  id: string
  status: 'listening' | 'thinking' | 'speaking'
  currentMessage?: string
}

export default function PitchMeetingPage() {
  const params = useParams()
  const router = useRouter()
  const { userId } = useAuth()
  const sessionId = params.sessionId as string

  // State
  const [session, setSession] = useState<any>(null)
  const [investors, setInvestors] = useState<InvestorProfile[]>([])
  const [currentPhase, setCurrentPhase] = useState<MeetingPhase>(MeetingPhase.PRE_MEETING)
  const [currentSlide, setCurrentSlide] = useState(1)
  const [slides, setSlides] = useState<any[]>([])
  const [transcript, setTranscript] = useState('')
  const [conversationHistory, setConversationHistory] = useState<any[]>([])
  const [investorStatuses, setInvestorStatuses] = useState<InvestorStatus[]>([])
  const [isRecording, setIsRecording] = useState(false)
  const [isPaused, setIsPaused] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Refs
  const audioQueueRef = useRef<any>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const pollingIntervalRef = useRef<NodeJS.Timeout | null>(null)

  // Load session data
  useEffect(() => {
    loadSessionData()
  }, [sessionId])

  async function loadSessionData() {
    try {
      const response = await fetch(`/api/pitch/session/${sessionId}`)
      if (!response.ok) throw new Error('Failed to load session')

      const data = await response.json()
      setSession(data.session)
      setInvestors(data.investors)
      setSlides(data.slides)

      // Initialize investor statuses
      const statuses: InvestorStatus[] = data.investors.map((inv: InvestorProfile) => ({
        id: inv.id,
        status: 'listening' as const
      }))
      setInvestorStatuses(statuses)

    } catch (error: any) {
      console.error('Failed to load session:', error)
      setError('Failed to load meeting session')
    }
  }

  // Start meeting
  async function startMeeting() {
    try {
      const response = await fetch('/api/pitch/meeting', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          type: 'start_meeting',
          data: {}
        })
      })

      if (!response.ok) throw new Error('Failed to start meeting')

      const result = await response.json()
      console.log('Meeting started:', result)

      // Start recording
      await startRecording()

      // Start polling for investor messages
      startPolling()

    } catch (error: any) {
      console.error('Failed to start meeting:', error)
      setError('Failed to start meeting')
    }
  }

  // Start audio recording
  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          sampleRate: 16000
        }
      })

      // Create audio context for processing
      audioContextRef.current = new AudioContext({ sampleRate: 16000 })

      // Create media recorder
      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm',
        audioBitsPerSecond: 16000
      })

      mediaRecorderRef.current = mediaRecorder

      mediaRecorder.ondataavailable = async (event) => {
        if (event.data.size > 0 && !isPaused) {
          // Send audio chunk to backend
          await sendAudioChunk(event.data)
        }
      }

      // Capture audio in 1-second chunks
      mediaRecorder.start(1000)
      setIsRecording(true)

      console.log('Recording started')

    } catch (error: any) {
      console.error('Failed to start recording:', error)
      setError('Microphone access denied')
    }
  }

  // Stop recording
  function stopRecording() {
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.stop()
      mediaRecorderRef.current.stream.getTracks().forEach(track => track.stop())
      mediaRecorderRef.current = null
    }

    if (audioContextRef.current) {
      audioContextRef.current.close()
      audioContextRef.current = null
    }

    setIsRecording(false)
    console.log('Recording stopped')
  }

  // Send audio chunk to backend
  async function sendAudioChunk(audioBlob: Blob) {
    try {
      // Convert to base64
      const reader = new FileReader()
      reader.readAsDataURL(audioBlob)
      reader.onloadend = async () => {
        const base64Audio = reader.result as string

        await fetch('/api/pitch/meeting', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId,
            type: 'audio_chunk',
            data: { audio: base64Audio }
          })
        })
      }
    } catch (error) {
      console.error('Failed to send audio chunk:', error)
    }
  }

  // Poll for investor messages
  function startPolling() {
    pollingIntervalRef.current = setInterval(async () => {
      try {
        const response = await fetch(`/api/pitch/messages/${sessionId}?since=${Date.now() - 5000}`)
        if (!response.ok) return

        const data = await response.json()

        if (data.messages && data.messages.length > 0) {
          for (const message of data.messages) {
            handleInvestorMessage(message)
          }
        }

        // Update phase if changed
        if (data.phase && data.phase !== currentPhase) {
          setCurrentPhase(data.phase)
        }

      } catch (error) {
        console.error('Polling error:', error)
      }
    }, 2000) // Poll every 2 seconds
  }

  // Stop polling
  function stopPolling() {
    if (pollingIntervalRef.current) {
      clearInterval(pollingIntervalRef.current)
      pollingIntervalRef.current = null
    }
  }

  // Handle investor message
  function handleInvestorMessage(message: InvestorMessage) {
    console.log('Investor message:', message)

    // Update investor status to speaking
    setInvestorStatuses(prev => prev.map(status =>
      status.id === message.investorId
        ? { ...status, status: 'speaking', currentMessage: message.message }
        : status
    ))

    // Add to conversation history
    setConversationHistory(prev => [...prev, {
      role: 'investor',
      investorName: message.investorName,
      content: message.message,
      timestamp: message.timestamp
    }])

    // Queue audio for playback
    if (audioQueueRef.current) {
      audioQueueRef.current.enqueue({
        url: message.audioUrl,
        duration: message.duration,
        onStart: () => {
          // Pause user microphone during investor speech
          setIsPaused(true)
        },
        onEnd: () => {
          // Resume user microphone
          setIsPaused(false)

          // Reset investor status
          setInvestorStatuses(prev => prev.map(status =>
            status.id === message.investorId
              ? { ...status, status: 'listening', currentMessage: undefined }
              : status
          ))
        }
      })
    }
  }

  // Handle slide change
  async function handleSlideChange(newSlide: number) {
    if (newSlide < 1 || newSlide > slides.length) return

    setCurrentSlide(newSlide)

    try {
      await fetch('/api/pitch/meeting', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          type: 'slide_change',
          data: { slideNumber: newSlide }
        })
      })
    } catch (error) {
      console.error('Failed to change slide:', error)
    }
  }

  // Handle "Pitched" button
  async function handlePitched() {
    try {
      await fetch('/api/pitch/meeting', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          type: 'pitched',
          data: {}
        })
      })

      setCurrentPhase(MeetingPhase.DELIBERATION)
    } catch (error) {
      console.error('Failed to mark pitched:', error)
    }
  }

  // End meeting
  async function endMeeting() {
    stopRecording()
    stopPolling()

    try {
      await fetch('/api/pitch/meeting', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          type: 'end_meeting',
          data: {}
        })
      })

      router.push(`/pitch-meeting/${sessionId}/results`)
    } catch (error) {
      console.error('Failed to end meeting:', error)
    }
  }

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopRecording()
      stopPolling()
    }
  }, [])

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-900">
        <div className="text-center">
          <p className="text-red-500 text-xl mb-4">{error}</p>
          <button
            onClick={() => router.push('/decks')}
            className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
          >
            Back to Decks
          </button>
        </div>
      </div>
    )
  }

  if (!session) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-900">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-screen bg-gray-900 text-white">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 bg-gray-800 border-b border-gray-700">
        <div>
          <h1 className="text-xl font-bold">Pitch Meeting</h1>
          <p className="text-sm text-gray-400">
            {currentPhase === MeetingPhase.PRE_MEETING && 'Pre-Meeting Introductions'}
            {currentPhase === MeetingPhase.PITCH && `Pitching - Slide ${currentSlide}/${slides.length}`}
            {currentPhase === MeetingPhase.DELIBERATION && 'Investors Deliberating'}
            {currentPhase === MeetingPhase.VERDICT && 'Final Verdict'}
            {currentPhase === MeetingPhase.ENDED && 'Meeting Ended'}
          </p>
        </div>

        {isRecording && (
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 bg-red-500 rounded-full animate-pulse"></div>
            <span className="text-sm">Recording</span>
          </div>
        )}

        {!isRecording && currentPhase === MeetingPhase.PRE_MEETING && (
          <button
            onClick={startMeeting}
            className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-semibold"
          >
            Start Meeting
          </button>
        )}
      </div>

      {/* Main Content */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Side - Slide Viewer */}
        <div className="flex-1 flex flex-col p-6">
          <SlideViewer
            slides={slides}
            currentSlide={currentSlide}
            deckId={session.deck_id}
          />

          {/* Transcript */}
          <div className="mt-4">
            <TranscriptDisplay
              transcript={transcript}
              conversationHistory={conversationHistory}
            />
          </div>

          {/* Controls */}
          {currentPhase === MeetingPhase.PITCH && (
            <div className="flex items-center justify-center gap-4 mt-4">
              <button
                onClick={() => handleSlideChange(currentSlide - 1)}
                disabled={currentSlide === 1}
                className="px-4 py-2 bg-gray-700 text-white rounded hover:bg-gray-600 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                ← Previous
              </button>

              <button
                onClick={handlePitched}
                className="px-8 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 font-semibold"
              >
                ✓ Pitched
              </button>

              <button
                onClick={() => handleSlideChange(currentSlide + 1)}
                disabled={currentSlide === slides.length}
                className="px-4 py-2 bg-gray-700 text-white rounded hover:bg-gray-600 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Next →
              </button>
            </div>
          )}

          {currentPhase === MeetingPhase.ENDED && (
            <div className="flex justify-center mt-4">
              <button
                onClick={() => router.push(`/pitch-meeting/${sessionId}/results`)}
                className="px-8 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-semibold"
              >
                View Results
              </button>
            </div>
          )}
        </div>

        {/* Right Side - Investors Panel */}
        <div className="w-96 bg-gray-800 border-l border-gray-700 p-6">
          <InvestorPanel
            investors={investors}
            statuses={investorStatuses}
          />
        </div>
      </div>

      {/* Audio Queue Manager */}
      <AudioQueueManager ref={audioQueueRef} />
    </div>
  )
}
