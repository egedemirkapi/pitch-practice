'use client'

import { useState, useEffect, useRef, useCallback, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useUser } from '@clerk/nextjs'

// ============================================================
//  TYPES
// ============================================================

interface DeckSlide {
  slide_number: number
  slide_title: string | null
  extracted_text: string
  key_points: string[]
}

interface CoachingResponse {
  action: 'guide' | 'interrupt' | 'praise' | 'correct'
  message: string
  why?: string
  fix?: string
  next_instruction: string
  let_them_continue: boolean
  advance_slide?: boolean
}

interface QuizQuestion {
  question: string
  options: string[]
  correct: string
  explanation: string
}

type SessionPhase = 'idle' | 'coach_speaking' | 'user_speaking' | 'processing'
type SlidePhase = 'introduce' | 'question' | 'practice' | 'feedback' | 'retry' | 'complete'
type OverallPhase = 'coaching' | 'quiz' | 'complete'

// ============================================================
//  COMPONENT
// ============================================================

function SpeechMentorContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const deckId = searchParams.get('deckId')
  const { user } = useUser()

  // --- Core state ---
  const [slides, setSlides] = useState<DeckSlide[]>([])
  const [pdfUrl, setPdfUrl] = useState<string | null>(null)
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0)
  const [sessionStarted, setSessionStarted] = useState(false)
  const [phase, setPhase] = useState<SessionPhase>('idle')
  const [slidePhase, setSlidePhase] = useState<SlidePhase>('introduce')
  const [overallPhase, setOverallPhase] = useState<OverallPhase>('coaching')

  // --- Transcript & coaching ---
  const [transcript, setTranscript] = useState('')
  const [interimText, setInterimText] = useState('')
  const [coaching, setCoaching] = useState<CoachingResponse | null>(null)
  const [conversationHistory, setConversationHistory] = useState<any[]>([])
  const [chatLog, setChatLog] = useState<Array<{ role: 'coach' | 'user'; text: string }>>([])

  // --- Quiz state ---
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([])
  const [currentQuizIndex, setCurrentQuizIndex] = useState(0)
  const [quizAnswers, setQuizAnswers] = useState<string[]>([])
  const [quizScore, setQuizScore] = useState(0)
  const [showQuizExplanation, setShowQuizExplanation] = useState(false)

  // --- Debug state ---
  const [debugLog, setDebugLog] = useState<Array<{ time: string; msg: string; type: 'info' | 'success' | 'error' }>>([])
  const [wsStatus, setWsStatus] = useState<'disconnected' | 'connecting' | 'connected' | 'error'>('disconnected')
  const [recorderStatus, setRecorderStatus] = useState<'inactive' | 'recording' | 'paused'>('inactive')

  // --- Refs ---
  const currentAudioRef = useRef<HTMLAudioElement | null>(null)
  const audioQueueRef = useRef<HTMLAudioElement[]>([])
  const wsRef = useRef<WebSocket | null>(null)
  const mediaStreamRef = useRef<MediaStream | null>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const silenceTimerRef = useRef<NodeJS.Timeout | null>(null)
  const confusionTimerRef = useRef<NodeJS.Timeout | null>(null)
  const confirmationTimerRef = useRef<NodeJS.Timeout | null>(null)
  const transcriptRef = useRef<string>('')
  const phaseRef = useRef<SessionPhase>('idle')
  const slidePhaseRef = useRef<SlidePhase>('introduce')
  const deepgramKeyRef = useRef<string | null>(null)
  const chatEndRef = useRef<HTMLDivElement | null>(null)
  const slidesRef = useRef<DeckSlide[]>([])
  const slideIndexRef = useRef(0)
  const conversationHistoryRef = useRef<any[]>([])
  const interruptedRef = useRef(false)
  const currentCoachMessageRef = useRef('')
  const sessionActiveRef = useRef(false)
  const utteranceEndFiredRef = useRef(false)

  // Debug logger
  const addDebugLog = useCallback((msg: string, type: 'info' | 'success' | 'error' = 'info') => {
    const time = new Date().toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })
    setDebugLog(prev => [...prev.slice(-30), { time, msg, type }])
    console.log(`[DEBUG ${time}] ${msg}`)
  }, [])

  // Keep refs in sync with state
  useEffect(() => { phaseRef.current = phase }, [phase])
  useEffect(() => { slidePhaseRef.current = slidePhase }, [slidePhase])
  useEffect(() => { slidesRef.current = slides }, [slides])
  useEffect(() => { slideIndexRef.current = currentSlideIndex }, [currentSlideIndex])
  useEffect(() => { conversationHistoryRef.current = conversationHistory }, [conversationHistory])

  // Auto-scroll chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [chatLog, phase])

  // ============================================================
  //  FETCH DATA
  // ============================================================

  useEffect(() => {
    if (deckId) {
      fetchSlides()
      fetchDeckInfo()
    }
  }, [deckId])

  const fetchSlides = async () => {
    try {
      const res = await fetch(`/api/deck/${deckId}/slides-with-feedback`)
      if (res.ok) {
        const data = await res.json()
        setSlides(data.slides || [])
      }
    } catch (err) {
      console.error('Failed to fetch slides:', err)
    }
  }

  const fetchDeckInfo = async () => {
    try {
      const res = await fetch(`/api/deck/${deckId}`)
      if (res.ok) {
        const data = await res.json()
        if (data.public_pdf_url) {
          setPdfUrl(data.public_pdf_url)
        }
      }
    } catch (err) {
      console.error('Failed to fetch deck info:', err)
    }
  }

  // ============================================================
  //  MIC + DEEPGRAM KEY: Initialize once per session
  // ============================================================

  const initSession = async () => {
    if (mediaStreamRef.current) return

    addDebugLog('Fetching Deepgram API key...', 'info')
    const tokenRes = await fetch('/api/deepgram/token')
    if (!tokenRes.ok) {
      addDebugLog(`Deepgram token failed: ${tokenRes.status}`, 'error')
      throw new Error(`Deepgram token failed: ${tokenRes.status}`)
    }
    const tokenData = await tokenRes.json()
    if (!tokenData.key) {
      addDebugLog('No Deepgram key in response', 'error')
      throw new Error('No Deepgram API key')
    }
    deepgramKeyRef.current = tokenData.key
    addDebugLog('Deepgram key obtained', 'success')

    addDebugLog('Requesting microphone access...', 'info')
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
    })
    mediaStreamRef.current = stream
    const tracks = stream.getAudioTracks()
    addDebugLog(`Mic acquired: ${tracks[0]?.label || 'default'}`, 'success')
  }

  // ============================================================
  //  PERSISTENT DEEPGRAM WEBSOCKET - ONE for entire session
  // ============================================================

  const initPersistentSocket = useCallback(() => {
    const key = deepgramKeyRef.current
    const stream = mediaStreamRef.current
    if (!key || !stream) {
      addDebugLog('Cannot init socket: missing key or stream', 'error')
      return
    }

    // Close existing if any
    if (wsRef.current) {
      wsRef.current.close()
      wsRef.current = null
    }

    addDebugLog('Opening persistent Deepgram socket...', 'info')
    setWsStatus('connecting')

    // Phase B: Improved timing params
    // utterance_end_ms=5000 (was 3000), endpointing=2000 (was 800)
    const ws = new WebSocket(
      `wss://api.deepgram.com/v1/listen?` +
      `model=nova-2&language=en&smart_format=true&punctuate=true&` +
      `interim_results=true&utterance_end_ms=5000&` +
      `vad_events=true&endpointing=2000`,
      ['token', key]
    )
    wsRef.current = ws

    ws.onopen = () => {
      addDebugLog('Deepgram WS connected (persistent)', 'success')
      setWsStatus('connected')

      // Start MediaRecorder - stays running for entire session
      try {
        const recorder = new MediaRecorder(stream, {
          mimeType: MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
            ? 'audio/webm;codecs=opus'
            : 'audio/webm'
        })
        mediaRecorderRef.current = recorder

        let chunkCount = 0
        recorder.ondataavailable = (event) => {
          if (event.data.size > 0 && wsRef.current?.readyState === WebSocket.OPEN) {
            chunkCount++
            if (chunkCount === 1 || chunkCount % 50 === 0) {
              addDebugLog(`Audio chunks sent: ${chunkCount}`, 'info')
            }
            wsRef.current.send(event.data)
          }
        }

        recorder.start(250)
        setRecorderStatus('recording')
        addDebugLog(`MediaRecorder started: ${recorder.mimeType}`, 'success')
      } catch (recErr) {
        addDebugLog(`MediaRecorder failed: ${recErr}`, 'error')
      }
    }

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data)

        // UtteranceEnd from Deepgram
        if (data.type === 'UtteranceEnd') {
          addDebugLog('UtteranceEnd detected', 'info')
          utteranceEndFiredRef.current = true

          // 2-second confirmation window for faster flow
          if (confirmationTimerRef.current) clearTimeout(confirmationTimerRef.current)
          confirmationTimerRef.current = setTimeout(() => {
            const text = transcriptRef.current.trim()
            const wordCount = text.split(/\s+/).filter(Boolean).length

            // Minimum 3 words before finalizing
            if (wordCount >= 3 && phaseRef.current === 'user_speaking') {
              addDebugLog(`Confirmed end: ${wordCount} words`, 'info')
              handleUserFinishedSpeaking()
            } else if (wordCount > 0 && wordCount < 3) {
              addDebugLog(`Too few words (${wordCount}), waiting...`, 'info')
            }
          }, 2000)

          return
        }

        if (!data.channel?.alternatives?.[0]) return
        const text = data.channel.alternatives[0].transcript
        if (!text) return

        if (data.is_final) {
          // During coach_speaking: check for user interrupt
          if (phaseRef.current === 'coach_speaking') {
            const wordCount = text.split(/\s+/).filter(Boolean).length
            if (wordCount >= 2) {
              // Check if this is echo from TTS or actual user speech
              const coachMsg = currentCoachMessageRef.current.toLowerCase()
              const userWords = text.toLowerCase().split(/\s+/)
              const coachWords = coachMsg.split(/\s+/)
              const overlapCount = userWords.filter((w: string) => coachWords.includes(w)).length
              const overlapRatio = userWords.length > 0 ? overlapCount / userWords.length : 1

              if (overlapRatio < 0.5) {
                // Real user speech, not echo - INTERRUPT
                addDebugLog(`USER INTERRUPT: "${text}" (overlap: ${Math.round(overlapRatio * 100)}%)`, 'success')
                handleUserInterrupt(text)
                return
              } else {
                addDebugLog(`Echo filtered: "${text}" (overlap: ${Math.round(overlapRatio * 100)}%)`, 'info')
              }
            }
            return
          }

          // During user_speaking: accumulate transcript
          if (phaseRef.current === 'user_speaking') {
            addDebugLog(`FINAL: "${text}"`, 'success')
            transcriptRef.current += text + ' '
            setTranscript(transcriptRef.current)
            setInterimText('')

            // Cancel any pending confirmation - they're still talking
            if (confirmationTimerRef.current) {
              clearTimeout(confirmationTimerRef.current)
              confirmationTimerRef.current = null
            }
            utteranceEndFiredRef.current = false

            // Reset confusion timer - user is talking
            clearConfusionTimer()

            // 5-second silence fallback for faster flow
            if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current)
            silenceTimerRef.current = setTimeout(() => {
              const text = transcriptRef.current.trim()
              const wordCount = text.split(/\s+/).filter(Boolean).length
              if (wordCount >= 3 && phaseRef.current === 'user_speaking') {
                addDebugLog(`Silence fallback: ${wordCount} words`, 'info')
                handleUserFinishedSpeaking()
              }
            }, 5000)
          }
        } else {
          // Interim results
          if (phaseRef.current === 'user_speaking') {
            setInterimText(text)
            clearConfusionTimer()
          }
        }
      } catch (parseErr) {
        // Ignore parse errors for non-JSON keepalive messages
      }
    }

    ws.onerror = (err) => {
      addDebugLog(`Deepgram WS error`, 'error')
      setWsStatus('error')
    }

    ws.onclose = (ev) => {
      addDebugLog(`Deepgram WS closed (${ev.code})`, 'info')
      setWsStatus('disconnected')

      // Auto-reconnect if session is still active
      if (sessionActiveRef.current) {
        addDebugLog('Reconnecting socket...', 'info')
        setTimeout(() => {
          if (sessionActiveRef.current) initPersistentSocket()
        }, 1000)
      }
    }
  }, [addDebugLog])

  const endSession = useCallback(() => {
    sessionActiveRef.current = false

    // Stop MediaRecorder
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop()
      setRecorderStatus('inactive')
    }
    mediaRecorderRef.current = null

    // Close WebSocket
    if (wsRef.current) {
      wsRef.current.close()
      wsRef.current = null
      setWsStatus('disconnected')
    }

    // Clear all timers
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current)
    if (confusionTimerRef.current) clearTimeout(confusionTimerRef.current)
    if (confirmationTimerRef.current) clearTimeout(confirmationTimerRef.current)
    silenceTimerRef.current = null
    confusionTimerRef.current = null
    confirmationTimerRef.current = null

    // Stop mic
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(t => t.stop())
      mediaStreamRef.current = null
    }

    // Stop audio
    stopAllAudio()
  }, [])

  // Cleanup on unmount
  useEffect(() => {
    return () => { endSession() }
  }, [endSession])

  // ============================================================
  //  CONFUSION DETECTION: 10s silence = coach helps
  // ============================================================

  const startConfusionTimer = useCallback(() => {
    clearConfusionTimer()
    confusionTimerRef.current = setTimeout(async () => {
      if (phaseRef.current !== 'user_speaking') return
      if (transcriptRef.current.trim().length > 10) return

      addDebugLog('User silent 7s, coach stepping in', 'info')
      setPhase('processing')
      await getCoachResponse('', true)
    }, 7000)
  }, [addDebugLog])

  const clearConfusionTimer = () => {
    if (confusionTimerRef.current) {
      clearTimeout(confusionTimerRef.current)
      confusionTimerRef.current = null
    }
  }

  // ============================================================
  //  USER INTERRUPT: Stop TTS, switch to listening
  // ============================================================

  const handleUserInterrupt = useCallback((spokenText: string) => {
    interruptedRef.current = true

    // Stop all audio playback
    stopAllAudio()

    // Switch to user speaking
    transcriptRef.current = spokenText + ' '
    setTranscript(transcriptRef.current)
    setPhase('user_speaking')

    // Start silence fallback for their continued speech
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current)
    silenceTimerRef.current = setTimeout(() => {
      const text = transcriptRef.current.trim()
      const wordCount = text.split(/\s+/).filter(Boolean).length
      if (wordCount >= 3 && phaseRef.current === 'user_speaking') {
        handleUserFinishedSpeaking()
      }
    }, 5000)

    startConfusionTimer()
  }, [startConfusionTimer])

  const stopAllAudio = () => {
    if (currentAudioRef.current) {
      currentAudioRef.current.pause()
      currentAudioRef.current.src = ''
      currentAudioRef.current = null
    }
    audioQueueRef.current.forEach(a => {
      a.pause()
      a.src = ''
    })
    audioQueueRef.current = []
  }

  // ============================================================
  //  HANDLE USER FINISHED SPEAKING
  // ============================================================

  const handleUserFinishedSpeaking = useCallback(() => {
    if (phaseRef.current !== 'user_speaking') return

    const userText = transcriptRef.current.trim()
    if (!userText) return

    addDebugLog(`User done: "${userText.substring(0, 60)}..." (${userText.split(/\s+/).length} words)`, 'info')

    // Clear timers
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current)
    if (confirmationTimerRef.current) clearTimeout(confirmationTimerRef.current)
    silenceTimerRef.current = null
    confirmationTimerRef.current = null
    clearConfusionTimer()

    setPhase('processing')
    setChatLog(prev => [...prev, { role: 'user', text: userText }])

    getCoachResponse(userText, false)
  }, [addDebugLog])

  // ============================================================
  //  COACH API CALL
  // ============================================================

  const getCoachResponse = async (userTranscript: string, silenceDetected: boolean) => {
    const slide = slidesRef.current[slideIndexRef.current]
    if (!slide) return

    try {
      addDebugLog(`Coach API: phase=${slidePhaseRef.current}, transcript=${userTranscript.length} chars`, 'info')

      const res = await fetch('/api/speech-mentor/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deckId,
          transcript: userTranscript,
          slideNumber: slide.slide_number,
          slideTitle: slide.slide_title,
          slideContent: slide.extracted_text,
          conversationHistory: conversationHistoryRef.current,
          isRealTimeCheck: false,
          silenceDetected,
          slidePhase: slidePhaseRef.current
        })
      })

      const data = await res.json()
      if (data.error) {
        addDebugLog(`Coach API error: ${data.error}`, 'error')
        switchToUserTurn()
        return
      }

      addDebugLog(`Coach: action=${data.coaching.action}, advance=${data.coaching.advance_slide}`, 'success')
      setCoaching(data.coaching)
      setConversationHistory(data.conversationHistory || [])
      setChatLog(prev => [...prev, { role: 'coach', text: data.coaching.message }])

      // Determine next slidePhase based on current phase and coach response
      const nextPhase = determineNextSlidePhase(slidePhaseRef.current, data.coaching)
      addDebugLog(`SlidePhase: ${slidePhaseRef.current} -> ${nextPhase}`, 'info')

      await speakCoachMessage(data.coaching.message)

      // After speaking, apply phase transition
      if (data.coaching.advance_slide) {
        advanceToNextSlide()
      } else {
        setSlidePhase(nextPhase)
        slidePhaseRef.current = nextPhase
        switchToUserTurn()
      }
    } catch (err) {
      addDebugLog(`Coach API failed: ${err}`, 'error')
      switchToUserTurn()
    }
  }

  const getSlideIntroduction = async () => {
    const slide = slidesRef.current[slideIndexRef.current]
    if (!slide) return

    setPhase('processing')
    setSlidePhase('introduce')
    slidePhaseRef.current = 'introduce'

    try {
      addDebugLog(`Introducing slide ${slide.slide_number}: "${slide.slide_title}"`, 'info')

      const res = await fetch('/api/speech-mentor/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deckId,
          transcript: '',
          slideNumber: slide.slide_number,
          slideTitle: slide.slide_title,
          slideContent: slide.extracted_text,
          conversationHistory: conversationHistoryRef.current,
          isRealTimeCheck: false,
          silenceDetected: false,
          slidePhase: 'introduce'
        })
      })

      const data = await res.json()
      if (data.error) {
        addDebugLog(`Intro error: ${data.error}`, 'error')
        switchToUserTurn()
        return
      }

      setCoaching(data.coaching)
      setConversationHistory(data.conversationHistory || [])
      setChatLog(prev => [...prev, { role: 'coach', text: data.coaching.message }])

      await speakCoachMessage(data.coaching.message)

      // After intro, move to question phase
      setSlidePhase('question')
      slidePhaseRef.current = 'question'
      switchToUserTurn()
    } catch (err) {
      addDebugLog(`Intro failed: ${err}`, 'error')
      switchToUserTurn()
    }
  }

  // ============================================================
  //  SLIDE PHASE STATE MACHINE
  // ============================================================

  const determineNextSlidePhase = (current: SlidePhase, coaching: CoachingResponse): SlidePhase => {
    // If coach says advance, we'll handle that separately
    if (coaching.advance_slide) return 'complete'

    switch (current) {
      case 'introduce':
        // After intro, coach asked a question -> question phase
        return 'question'
      case 'question':
        // After answering question, move to practice
        return 'practice'
      case 'practice':
        // After practice, coach gives feedback
        // If praise -> complete, if correct -> retry
        if (coaching.action === 'praise') return 'complete'
        return 'retry'
      case 'feedback':
        if (coaching.action === 'praise') return 'complete'
        return 'retry'
      case 'retry':
        // After retry, either praise (complete) or retry again
        if (coaching.action === 'praise') return 'complete'
        return 'retry'
      default:
        return 'question'
    }
  }

  const advanceToNextSlide = () => {
    addDebugLog('Advancing to next slide', 'success')

    if (slideIndexRef.current < slidesRef.current.length - 1) {
      const nextIndex = slideIndexRef.current + 1
      setCurrentSlideIndex(nextIndex)
      slideIndexRef.current = nextIndex
      setTranscript('')
      setInterimText('')
      transcriptRef.current = ''
      setCoaching(null)

      // Introduce next slide after a beat
      setTimeout(() => getSlideIntroduction(), 800)
    } else {
      // Last slide completed -> quiz mode
      addDebugLog('All slides complete! Starting quiz...', 'success')
      startQuiz()
    }
  }

  const switchToUserTurn = () => {
    transcriptRef.current = ''
    setTranscript('')
    setInterimText('')
    interruptedRef.current = false
    utteranceEndFiredRef.current = false
    setPhase('user_speaking')
    startConfusionTimer()
  }

  // ============================================================
  //  TTS: Sentence-level parallel fetch, sequential playback
  // ============================================================

  const speakCoachMessage = async (message: string): Promise<void> => {
    setPhase('coach_speaking')
    currentCoachMessageRef.current = message
    interruptedRef.current = false

    // Split into sentences for parallel TTS
    const sentences = message
      .split(/(?<=[.!?])\s+/)
      .filter(s => s.trim().length > 0)

    if (sentences.length === 0) return

    // Fire TTS requests in parallel
    const ttsPromises = sentences.map(sentence =>
      fetchTTSAudio(sentence).catch(() => null)
    )

    // Wait for all TTS to complete (or fail)
    const audioBlobs = await Promise.all(ttsPromises)

    // Play sequentially, checking for interrupts between sentences
    for (let i = 0; i < audioBlobs.length; i++) {
      if (interruptedRef.current) {
        addDebugLog(`TTS interrupted at sentence ${i + 1}/${audioBlobs.length}`, 'info')
        break
      }

      const blob = audioBlobs[i]
      if (!blob) continue

      await playAudioBlob(blob)
    }
  }

  const fetchTTSAudio = async (text: string): Promise<Blob | null> => {
    try {
      const res = await fetch('/api/tts/deepgram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, voice: 'aura-angus-en' })
      })

      if (!res.ok) return null
      return await res.blob()
    } catch {
      return null
    }
  }

  const playAudioBlob = (blob: Blob): Promise<void> => {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(blob)
      const audio = new Audio(url)
      currentAudioRef.current = audio
      audioQueueRef.current.push(audio)

      audio.onended = () => {
        URL.revokeObjectURL(url)
        currentAudioRef.current = null
        audioQueueRef.current = audioQueueRef.current.filter(a => a !== audio)
        resolve()
      }
      audio.onerror = () => {
        URL.revokeObjectURL(url)
        currentAudioRef.current = null
        audioQueueRef.current = audioQueueRef.current.filter(a => a !== audio)
        resolve()
      }

      audio.play().catch(() => resolve())
    })
  }

  // ============================================================
  //  QUIZ MODE
  // ============================================================

  const startQuiz = async () => {
    setOverallPhase('quiz')
    setPhase('processing')
    setChatLog(prev => [...prev, { role: 'coach', text: "Great work going through all your slides! Now let's test your knowledge with a quick quiz." }])

    try {
      addDebugLog('Generating quiz...', 'info')
      const res = await fetch('/api/speech-mentor/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deckId,
          generateQuiz: true,
          slideCount: slidesRef.current.length
        })
      })

      const data = await res.json()
      if (data.quiz?.questions) {
        setQuizQuestions(data.quiz.questions)
        setCurrentQuizIndex(0)
        setQuizAnswers([])
        setQuizScore(0)
        addDebugLog(`Quiz loaded: ${data.quiz.questions.length} questions`, 'success')

        // Speak intro
        await speakCoachMessage("Great work going through all your slides! Now let's test what you've learned. Here's your first question.")
        setPhase('idle')
      } else {
        addDebugLog('Quiz generation failed', 'error')
        setOverallPhase('complete')
        setPhase('idle')
      }
    } catch (err) {
      addDebugLog(`Quiz error: ${err}`, 'error')
      setOverallPhase('complete')
      setPhase('idle')
    }
  }

  const answerQuiz = async (answer: string) => {
    const question = quizQuestions[currentQuizIndex]
    if (!question) return

    const isCorrect = answer === question.correct
    if (isCorrect) setQuizScore(prev => prev + 1)
    setQuizAnswers(prev => [...prev, answer])
    setShowQuizExplanation(true)

    // Speak explanation
    const prefix = isCorrect ? "Correct! " : `Not quite. The answer is ${question.correct}. `
    await speakCoachMessage(prefix + question.explanation)
  }

  const nextQuizQuestion = () => {
    setShowQuizExplanation(false)
    if (currentQuizIndex < quizQuestions.length - 1) {
      setCurrentQuizIndex(prev => prev + 1)
    } else {
      // Quiz complete
      setOverallPhase('complete')
      const scoreMsg = `Quiz complete! You scored ${quizScore + (quizAnswers[currentQuizIndex] === quizQuestions[currentQuizIndex]?.correct ? 1 : 0)} out of ${quizQuestions.length}. ${quizScore >= quizQuestions.length * 0.8 ? "Excellent work!" : quizScore >= quizQuestions.length * 0.5 ? "Good foundation, keep practicing!" : "There's room to grow. Review the feedback and try again."}`
      setChatLog(prev => [...prev, { role: 'coach', text: scoreMsg }])
      speakCoachMessage(scoreMsg)
    }
  }

  // ============================================================
  //  SESSION MANAGEMENT
  // ============================================================

  const startSession = async () => {
    try {
      await initSession()
      sessionActiveRef.current = true
      setSessionStarted(true)

      // Initialize persistent socket
      initPersistentSocket()

      // Coach introduces first slide after socket is ready
      setTimeout(() => {
        getSlideIntroduction()
      }, 1500)
    } catch (err: any) {
      console.error('Failed to start session:', err)
      alert('Failed to initialize microphone: ' + err.message)
    }
  }

  // ============================================================
  //  RENDER
  // ============================================================

  const currentSlide = slides[currentSlideIndex]

  if (!deckId) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <div className="text-center">
          <p className="text-xl text-red-400">No deck selected</p>
          <button onClick={() => router.push('/dashboard')}
            className="mt-4 px-6 py-2 bg-blue-600 text-white rounded-lg">
            Go to Dashboard
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white">
      {!sessionStarted ? (
        /* ===== SESSION START ===== */
        <div className="min-h-screen flex items-center justify-center p-8 relative">
          {/* Background glow effect */}
          <div className="absolute inset-0 pointer-events-none">
            <div className="absolute top-1/3 left-1/4 w-96 h-96 bg-orange-500/10 rounded-full blur-3xl" />
          </div>

          <div className="max-w-lg relative z-10">
            <div className="mb-8">
              <h1 className="text-3xl font-bold mb-3">Coach Marcus</h1>
              <p className="text-gray-400 leading-relaxed">
                Voice coaching session. Mic stays on, coach controls the flow. Speak naturally.
              </p>
            </div>

            <div className="space-y-3 text-sm text-gray-400 mb-8 border border-white/10 p-6 bg-black/20">
              <div className="flex gap-3">
                <span className="text-orange-500 font-mono font-semibold">01</span>
                <span>Coach introduces each slide and teaches fundamentals</span>
              </div>
              <div className="flex gap-3">
                <span className="text-orange-500 font-mono font-semibold">02</span>
                <span>You answer questions and practice pitching</span>
              </div>
              <div className="flex gap-3">
                <span className="text-orange-500 font-mono font-semibold">03</span>
                <span>Coach evaluates and advances when ready</span>
              </div>
              <div className="flex gap-3">
                <span className="text-orange-500 font-mono font-semibold">04</span>
                <span>Quiz at the end to test knowledge</span>
              </div>
            </div>

            <button onClick={startSession}
              className="px-6 py-3 bg-orange-500 text-black font-semibold hover:bg-orange-400 transition-colors">
              Start coaching session
            </button>
          </div>
        </div>
      ) : overallPhase === 'quiz' ? (
        /* ===== QUIZ MODE ===== */
        <div className="min-h-screen bg-[#0a0a0a]">
          <div className="max-w-2xl mx-auto px-6 py-16">
            {quizQuestions.length > 0 && currentQuizIndex < quizQuestions.length ? (
              <>
                <div className="mb-8 flex items-center justify-between">
                  <span className="text-sm text-gray-400">Question {currentQuizIndex + 1} of {quizQuestions.length}</span>
                  <span className="text-sm font-medium text-white">Score: {quizScore}/{currentQuizIndex + (showQuizExplanation ? 1 : 0)}</span>
                </div>

                <div className="mb-8">
                  <h2 className="text-2xl font-semibold text-white mb-6 leading-tight">{quizQuestions[currentQuizIndex].question}</h2>

                  <div className="space-y-2">
                    {quizQuestions[currentQuizIndex].options.map((option, idx) => {
                      const letter = option.charAt(0)
                      const isSelected = quizAnswers[currentQuizIndex] === letter
                      const isCorrect = letter === quizQuestions[currentQuizIndex].correct
                      const showResult = showQuizExplanation

                      return (
                        <button
                          key={idx}
                          onClick={() => !showQuizExplanation && answerQuiz(letter)}
                          disabled={showQuizExplanation}
                          className={`w-full text-left p-4 border transition-all text-sm ${
                            showResult && isCorrect ? 'bg-green-500/20 border-green-500 text-green-400' :
                            showResult && isSelected && !isCorrect ? 'bg-red-500/20 border-red-500 text-red-400' :
                            !showResult ? 'bg-black/40 border-white/10 hover:border-orange-500 cursor-pointer text-white' :
                            'bg-black/20 border-white/5 text-gray-600'
                          }`}
                        >
                          {option}
                        </button>
                      )
                    })}
                  </div>

                  {showQuizExplanation && (
                    <div className="mt-6 p-4 bg-black/40 border border-white/10">
                      <p className="text-sm text-gray-300 mb-4">{quizQuestions[currentQuizIndex].explanation}</p>
                      <button
                        onClick={nextQuizQuestion}
                        className="px-4 py-2 bg-orange-500 text-black font-semibold hover:bg-orange-400 transition-colors"
                      >
                        {currentQuizIndex < quizQuestions.length - 1 ? 'Next question' : 'See results'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Progress */}
                <div className="w-full bg-white/10 h-1">
                  <div className="bg-orange-500 h-1 transition-all duration-500"
                    style={{ width: `${((currentQuizIndex + 1) / quizQuestions.length) * 100}%` }} />
                </div>
              </>
            ) : (
              <div className="text-center py-16">
                <div className="animate-spin h-6 w-6 border-2 border-orange-500 border-t-transparent rounded-full mx-auto mb-4" />
                <p className="text-gray-400">Generating quiz...</p>
              </div>
            )}
          </div>
        </div>
      ) : overallPhase === 'complete' ? (
        /* ===== SESSION COMPLETE ===== */
        <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center p-8 relative">
          {/* Background glow effect */}
          <div className="absolute inset-0 pointer-events-none">
            <div className="absolute bottom-1/3 right-1/4 w-96 h-96 bg-orange-500/10 rounded-full blur-3xl" />
          </div>

          <div className="max-w-lg relative z-10">
            <h1 className="text-3xl font-bold mb-6">Session complete</h1>
            {quizQuestions.length > 0 && (
              <div className="border border-white/10 bg-black/40 p-6 mb-6">
                <p className="text-4xl font-bold text-orange-500 mb-2">{quizScore} / {quizQuestions.length}</p>
                <p className="text-sm text-gray-400">Quiz score</p>
              </div>
            )}
            <p className="text-gray-400 mb-8 leading-relaxed">
              {quizScore >= (quizQuestions.length || 1) * 0.8
                ? "Strong performance. You have a solid grasp of the material."
                : "Good session. Review the feedback and practice again to improve."
              }
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => router.push('/dashboard')}
                className="px-4 py-2 border border-white/20 hover:border-white/40 transition-colors text-white"
              >
                Dashboard
              </button>
              <button
                onClick={() => window.location.reload()}
                className="px-4 py-2 bg-orange-500 text-black font-semibold hover:bg-orange-400 transition-colors"
              >
                Practice again
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* ===== MAIN COACHING SESSION ===== */
        <div className="flex h-screen bg-[#0a0a0a]">
          {/* LEFT: Slide + Transcript */}
          <div className="flex-1 flex flex-col overflow-hidden border-r border-white/10">
            {/* Slide Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
              <div className="flex items-center gap-4">
                <span className="text-sm font-medium text-white">
                  Slide {currentSlide?.slide_number || currentSlideIndex + 1} / {slides.length}
                </span>
                <span className="text-xs px-2 py-1 bg-orange-500/20 text-orange-400 font-mono border border-orange-500/30">
                  {slidePhase}
                </span>
              </div>

              <div className="flex items-center gap-3">
                {phase === 'coach_speaking' && (
                  <span className="flex items-center gap-2 text-gray-400 text-xs font-medium">
                    <span className="w-2 h-2 bg-orange-500 rounded-full animate-pulse" />
                    Coach speaking
                  </span>
                )}
                {phase === 'user_speaking' && (
                  <span className="flex items-center gap-2 text-gray-400 text-xs font-medium">
                    <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                    Your turn
                  </span>
                )}
                {phase === 'processing' && (
                  <span className="flex items-center gap-2 text-gray-400 text-xs font-medium">
                    <span className="w-2 h-2 bg-gray-500 rounded-full animate-pulse" />
                    Thinking
                  </span>
                )}
              </div>
            </div>

            {/* Slide Display */}
            <div className="flex-1 min-h-0 overflow-hidden">
              {pdfUrl ? (
                <iframe
                  src={`${pdfUrl}#page=${currentSlide?.slide_number || 1}`}
                  className="w-full h-full border-0"
                  title="Pitch Deck Slide"
                />
              ) : currentSlide ? (
                <div className="w-full h-full bg-black/40 p-12 flex flex-col justify-center relative">
                  <h1 className="text-3xl font-semibold text-white mb-6 leading-tight">
                    {currentSlide.slide_title || 'Untitled Slide'}
                  </h1>
                  {currentSlide.extracted_text && (
                    <div className="text-base text-gray-300 leading-relaxed mb-4">
                      {currentSlide.extracted_text.split('\n').slice(0, 5).map((line, idx) => (
                        <p key={idx} className="mb-2">{line}</p>
                      ))}
                    </div>
                  )}
                  {currentSlide.key_points?.length > 0 && (
                    <ul className="space-y-2 mt-4">
                      {currentSlide.key_points.slice(0, 4).map((point, idx) => (
                        <li key={idx} className="flex items-start gap-2 text-sm text-gray-300">
                          <span className="text-orange-500 mt-1">•</span>
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="absolute bottom-6 right-6 text-xs text-gray-600 font-mono">
                    {currentSlide.slide_number} / {slides.length}
                  </div>
                </div>
              ) : (
                <div className="w-full h-full flex items-center justify-center text-gray-500">
                  Loading slides...
                </div>
              )}
            </div>

            {/* Live Transcript */}
            <div className="px-6 py-4 border-t border-white/10 min-h-[100px]">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">Your speech</span>
                {phase === 'user_speaking' && (
                  <span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse" />
                )}
              </div>
              <p className="text-sm text-white leading-relaxed">
                {transcript}
                {interimText && <span className="text-gray-500 italic">{interimText}</span>}
                {!transcript && !interimText && phase === 'user_speaking' && (
                  <span className="text-gray-500 italic">Speak when ready...</span>
                )}
              </p>
            </div>

            {/* Progress bar */}
            <div className="px-6 py-2 border-t border-white/10">
              <div className="w-full bg-white/10 h-1">
                <div className="bg-orange-500 h-1 transition-all duration-500"
                  style={{ width: `${((currentSlideIndex + 1) / slides.length) * 100}%` }} />
              </div>
            </div>

            {/* Debug Panel */}
            <div className="px-6 py-3 border-t border-white/10 bg-black/40">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">System</span>
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className={`w-1.5 h-1.5 rounded-full ${
                      wsStatus === 'connected' ? 'bg-green-500' :
                      wsStatus === 'connecting' ? 'bg-yellow-500 animate-pulse' :
                      wsStatus === 'error' ? 'bg-red-500' : 'bg-gray-600'
                    }`} />
                    <span className="text-xs text-gray-500 font-mono">WS</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className={`w-1.5 h-1.5 rounded-full ${
                      recorderStatus === 'recording' ? 'bg-red-500 animate-pulse' :
                      recorderStatus === 'paused' ? 'bg-yellow-500' : 'bg-gray-600'
                    }`} />
                    <span className="text-xs text-gray-500 font-mono">REC</span>
                  </div>
                </div>
              </div>
              <div className="space-y-0.5 font-mono text-[9px] max-h-[120px] overflow-y-auto">
                {debugLog.slice(-10).map((log, idx) => (
                  <div key={idx} className={`${
                    log.type === 'success' ? 'text-green-400' :
                    log.type === 'error' ? 'text-red-400' : 'text-gray-500'
                  }`}>
                    <span className="text-gray-600">{log.time}</span> {log.msg}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* RIGHT: Coach Panel */}
          <div className="w-[380px] bg-black/20 flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-white/10">
              <h3 className="font-semibold text-sm text-white">Coach Marcus</h3>
              <p className="text-xs text-gray-500">Voice AI Coach</p>
            </div>

            {/* Chat Log */}
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
              {chatLog.map((msg, idx) => (
                <div key={idx}>
                  <div className={`text-xs font-medium text-gray-500 mb-1 ${
                    msg.role === 'coach' ? '' : 'text-right'
                  }`}>
                    {msg.role === 'coach' ? 'Coach' : 'You'}
                  </div>
                  <div className={`text-sm leading-relaxed ${
                    msg.role === 'coach'
                      ? 'bg-black/40 border border-white/10 p-3 text-gray-200'
                      : 'bg-white/5 p-3 text-gray-300 ml-8'
                  }`}>
                    {msg.text}
                  </div>
                </div>
              ))}

              {phase === 'processing' && (
                <div>
                  <div className="text-xs font-medium text-gray-500 mb-1">Coach</div>
                  <div className="bg-black/40 border border-white/10 p-3">
                    <div className="flex items-center gap-2">
                      <div className="w-1 h-1 bg-orange-500 rounded-full animate-pulse" />
                      <div className="w-1 h-1 bg-orange-500 rounded-full animate-pulse" style={{ animationDelay: '0.2s' }} />
                      <div className="w-1 h-1 bg-orange-500 rounded-full animate-pulse" style={{ animationDelay: '0.4s' }} />
                    </div>
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Current Coaching Card */}
            {coaching && (
              <div className="px-6 py-4 border-t border-white/10 bg-black/40">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">{coaching.action}</span>
                </div>

                {coaching.fix && coaching.action !== 'praise' && (
                  <div className="bg-black/40 border border-white/10 p-3 mb-2">
                    <p className="text-xs font-medium text-gray-500 mb-1">Suggested:</p>
                    <p className="text-sm text-gray-200">"{coaching.fix}"</p>
                  </div>
                )}

                {coaching.why && (
                  <p className="text-xs text-gray-400">{coaching.why}</p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default function SpeechMentorPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-16 w-16 border-4 border-orange-500 border-t-transparent mb-4"></div>
          <p className="text-xl font-semibold text-white">Loading speech mentor...</p>
        </div>
      </div>
    }>
      <SpeechMentorContent />
    </Suspense>
  )
}
