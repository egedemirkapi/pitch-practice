import { AgentPool } from '../agents/agent-pool'
import { InterruptionQueue } from '../agents/interruption-queue'
import { InvestorProfile, MeetingContext, AgentThought } from '../agents/investor-agent'
import { DeepgramStreamingSTT } from '../voice/deepgram-streaming'
import { generateInvestorSpeech, generateMultipleInvestorSpeeches } from '../voice/investor-tts'
import { createSupabaseAdminClient } from '@/lib/db/supabase'

export enum MeetingPhase {
  PRE_MEETING = 'pre_meeting', // Introductions and small talk
  PITCH = 'pitch', // Main pitch phase
  DELIBERATION = 'deliberation', // Investors discuss
  VERDICT = 'verdict', // Final feedback
  ENDED = 'ended'
}

export enum PitchSubPhase {
  PRESENTING = 'presenting', // User actively speaking
  SILENCE = 'silence', // Silence detected
  QUESTION = 'question', // Waiting for user response
  THINKING = 'thinking' // Background AI processing
}

export interface OrchestratorConfig {
  sessionId: string
  userId: string
  deckId: string
  investors: InvestorProfile[]
  difficulty: 'easy' | 'medium' | 'hard' | 'brutal'
  silenceThreshold: number // Seconds before triggering question
}

export interface OrchestratorState {
  phase: MeetingPhase
  subPhase: PitchSubPhase
  currentSlide: number
  slideCount: number
  silenceTimer: number
  lastTranscript: string
  conversationHistory: any[]
}

export interface InvestorMessage {
  investorId: string
  investorName: string
  message: string
  audioUrl: string
  duration: number
  timestamp: number
  type: 'interruption' | 'question' | 'deliberation' | 'verdict'
}

/**
 * MeetingOrchestrator - Central coordinator for pitch meeting simulation
 *
 * Responsibilities:
 * - Manages meeting phases (pre-meeting → pitch → deliberation → verdict)
 * - Coordinates agent pool for parallel thinking
 * - Manages interruption queue and delivery
 * - Handles silence detection and question generation
 * - Integrates STT and TTS
 * - Saves all interactions to database
 */
export class MeetingOrchestrator {
  private config: OrchestratorConfig
  private state: OrchestratorState
  private agentPool: AgentPool
  private interruptionQueue: InterruptionQueue
  private stt?: DeepgramStreamingSTT
  private supabase = createSupabaseAdminClient()

  // Callbacks for external communication (e.g., WebSocket)
  private onMessageCallback?: (message: InvestorMessage) => void
  private onTranscriptCallback?: (text: string, isFinal: boolean) => void
  private onPhaseChangeCallback?: (phase: MeetingPhase) => void

  constructor(config: OrchestratorConfig) {
    this.config = config

    // Initialize state
    this.state = {
      phase: MeetingPhase.PRE_MEETING,
      subPhase: PitchSubPhase.PRESENTING,
      currentSlide: 1,
      slideCount: 0,
      silenceTimer: 0,
      lastTranscript: '',
      conversationHistory: []
    }

    // Initialize agent pool
    this.agentPool = new AgentPool({
      minInterruptionGap: this.getSilenceThreshold() * 1000,
      maxInterruptionsPerInvestor: this.getMaxInterruptions()
    })

    // Initialize interruption queue
    this.interruptionQueue = new InterruptionQueue({
      minDeliveryGap: this.getSilenceThreshold() * 1000
    })

    console.log(`[Orchestrator] Initialized for session ${config.sessionId}`)
  }

  /**
   * Initialize orchestrator with deck context and investors
   */
  async initialize(): Promise<void> {
    console.log('[Orchestrator] Initializing...')

    // Fetch deck details
    const { data: deck, error: deckError } = await this.supabase
      .from('decks')
      .select('*')
      .eq('id', this.config.deckId)
      .single()

    if (deckError || !deck) {
      throw new Error('Failed to fetch deck')
    }

    // Fetch slides to get count
    const { data: slides, error: slidesError } = await this.supabase
      .from('slides')
      .select('*')
      .eq('deck_id', this.config.deckId)
      .order('position')

    if (slidesError) {
      throw new Error('Failed to fetch slides')
    }

    this.state.slideCount = slides?.length || 0

    // Build meeting context
    const meetingContext: MeetingContext = {
      deckId: this.config.deckId,
      companyName: deck.company_name || 'Your Company',
      companyStage: deck.company_stage || 'pre-seed',
      industry: deck.industry || 'tech',
      founderExperience: deck.founder_experience || 'first-time',
      currentSlide: 1,
      slideTitle: slides?.[0]?.title || '',
      slideContent: slides?.[0]?.content || '',
      conversationHistory: [],
      businessMetrics: {
        revenue_arr: deck.revenue_arr,
        users_count: deck.users_count,
        growth_rate: deck.growth_rate,
        ask_amount: deck.ask_amount
      }
    }

    // Initialize agent pool
    await this.agentPool.initialize(this.config.investors, meetingContext)

    console.log('[Orchestrator] Initialized successfully')
  }

  /**
   * Start the meeting - begins pre-meeting phase
   */
  async start(): Promise<void> {
    console.log('[Orchestrator] Starting meeting')

    this.state.phase = MeetingPhase.PRE_MEETING

    if (this.onPhaseChangeCallback) {
      this.onPhaseChangeCallback(MeetingPhase.PRE_MEETING)
    }

    // Generate pre-meeting introduction
    await this.runPreMeetingPhase()
  }

  /**
   * Pre-meeting phase: 1-2 investors greet founder with small talk
   */
  private async runPreMeetingPhase(): Promise<void> {
    console.log('[Orchestrator] Running pre-meeting phase')

    // Select 1-2 investors to speak
    const speakingInvestors = this.config.investors.slice(0, 2)

    const introductions = [
      {
        investorId: speakingInvestors[0].id,
        message: `Hey, thanks for coming in today! I'm ${speakingInvestors[0].name}. Before we dive into your deck, tell me a bit about yourself - where are you from, what's your background?`,
        sessionId: this.config.sessionId
      }
    ]

    // Generate speech
    const results = await generateMultipleInvestorSpeeches(introductions)

    // Deliver first introduction
    if (results.length > 0) {
      const message: InvestorMessage = {
        investorId: results[0].investorId,
        investorName: speakingInvestors[0].name,
        message: introductions[0].message,
        audioUrl: results[0].audioUrl,
        duration: results[0].duration,
        timestamp: Date.now(),
        type: 'question'
      }

      this.deliverInvestorMessage(message)

      // Save to database
      await this.saveMessage(message)

      // Auto-transition to pitch after 30 seconds
      setTimeout(() => {
        if (this.state.phase === MeetingPhase.PRE_MEETING) {
          this.transitionToPitch()
        }
      }, 30000)
    }
  }

  /**
   * Transition to pitch phase
   */
  private async transitionToPitch(): Promise<void> {
    console.log('[Orchestrator] Transitioning to pitch phase')

    this.state.phase = MeetingPhase.PITCH
    this.state.subPhase = PitchSubPhase.PRESENTING

    if (this.onPhaseChangeCallback) {
      this.onPhaseChangeCallback(MeetingPhase.PITCH)
    }

    // Optional: Have an investor say "Alright, let's see your deck"
    const transitionMessage = {
      investorId: this.config.investors[0].id,
      message: "Alright, let's dive into your pitch. Start whenever you're ready.",
      sessionId: this.config.sessionId
    }

    const result = await generateInvestorSpeech(transitionMessage)

    const message: InvestorMessage = {
      investorId: result.investorId,
      investorName: this.config.investors[0].name,
      message: transitionMessage.message,
      audioUrl: result.audioUrl,
      duration: result.duration,
      timestamp: Date.now(),
      type: 'question'
    }

    this.deliverInvestorMessage(message)
    await this.saveMessage(message)
  }

  /**
   * Handle transcript from STT
   * Main entry point for user speech processing
   */
  async handleTranscript(text: string, isFinal: boolean): Promise<void> {
    // Reset silence timer when user speaks
    this.state.silenceTimer = 0
    this.state.lastTranscript = text

    // Broadcast transcript for live captions
    if (this.onTranscriptCallback) {
      this.onTranscriptCallback(text, isFinal)
    }

    // Only process final transcripts for decision-making
    if (!isFinal || text.trim().length === 0) {
      return
    }

    console.log(`[Orchestrator] Processing transcript: "${text.substring(0, 100)}..."`)

    // Save user message
    await this.saveUserMessage(text)

    // Update conversation history
    this.state.conversationHistory.push({
      role: 'user',
      content: text,
      timestamp: Date.now()
    })

    // Process based on current phase
    if (this.state.phase === MeetingPhase.PITCH) {
      await this.processPitchTranscript(text)
    }
  }

  /**
   * Process transcript during pitch phase
   */
  private async processPitchTranscript(transcript: string): Promise<void> {
    this.state.subPhase = PitchSubPhase.THINKING

    // All agents think in parallel
    const thoughts = await this.agentPool.processAllAgents(
      transcript,
      this.state.currentSlide,
      true
    )

    console.log(`[Orchestrator] Received ${thoughts.length} thoughts from agents`)

    // Add interruptions to queue
    const interruptions = thoughts.filter(t => t.shouldInterrupt)
    if (interruptions.length > 0) {
      this.interruptionQueue.add(interruptions)
      console.log(`[Orchestrator] Added ${interruptions.length} interruptions to queue`)
    }

    // Try to deliver an interruption
    await this.processInterruptions()

    // Back to presenting
    this.state.subPhase = PitchSubPhase.PRESENTING
  }

  /**
   * Process interruption queue and deliver if ready
   */
  private async processInterruptions(): Promise<void> {
    if (!this.interruptionQueue.hasReady()) {
      return
    }

    const interruption = this.interruptionQueue.next()

    if (!interruption || !interruption.message) {
      return
    }

    console.log(`[Orchestrator] Delivering interruption from ${interruption.investorName}`)

    // Generate speech
    const result = await generateInvestorSpeech({
      investorId: interruption.investorId,
      message: interruption.message,
      sessionId: this.config.sessionId
    })

    const message: InvestorMessage = {
      investorId: interruption.investorId,
      investorName: interruption.investorName,
      message: interruption.message,
      audioUrl: result.audioUrl,
      duration: result.duration,
      timestamp: Date.now(),
      type: 'interruption'
    }

    this.deliverInvestorMessage(message)

    // Record speaking time
    this.agentPool.recordSpeech(interruption.investorId, result.duration)

    // Save to database
    await this.saveMessage(message)

    // Update sub-phase
    this.state.subPhase = PitchSubPhase.QUESTION
  }

  /**
   * Handle silence detection (6 seconds)
   */
  async handleSilence(): Promise<void> {
    if (this.state.phase !== MeetingPhase.PITCH) {
      return
    }

    console.log('[Orchestrator] Silence detected')

    this.state.subPhase = PitchSubPhase.SILENCE

    // Query all agents for questions
    const willingQuestioners = await this.agentPool.onSilenceDetected(this.state.currentSlide)

    if (willingQuestioners.length === 0) {
      console.log('[Orchestrator] No investors want to ask questions')
      this.state.subPhase = PitchSubPhase.PRESENTING
      return
    }

    // Select best speaker
    const selected = this.agentPool.selectBestSpeaker(willingQuestioners)

    if (!selected || !selected.message) {
      this.state.subPhase = PitchSubPhase.PRESENTING
      return
    }

    console.log(`[Orchestrator] ${selected.investorName} asking question after silence`)

    // Generate speech
    const result = await generateInvestorSpeech({
      investorId: selected.investorId,
      message: selected.message,
      sessionId: this.config.sessionId
    })

    const message: InvestorMessage = {
      investorId: selected.investorId,
      investorName: selected.investorName,
      message: selected.message,
      audioUrl: result.audioUrl,
      duration: result.duration,
      timestamp: Date.now(),
      type: 'question'
    }

    this.deliverInvestorMessage(message)
    this.agentPool.recordSpeech(selected.investorId, result.duration)
    await this.saveMessage(message)

    this.state.subPhase = PitchSubPhase.QUESTION
  }

  /**
   * Handle slide change
   */
  async changeSlide(slideNumber: number): Promise<void> {
    if (slideNumber < 1 || slideNumber > this.state.slideCount) {
      console.warn(`[Orchestrator] Invalid slide number: ${slideNumber}`)
      return
    }

    this.state.currentSlide = slideNumber

    // Fetch new slide content
    const { data: slide } = await this.supabase
      .from('slides')
      .select('*')
      .eq('deck_id', this.config.deckId)
      .eq('position', slideNumber)
      .single()

    if (slide) {
      // Update context with new slide info
      this.agentPool.updateContext({
        currentSlide: slideNumber,
        slideTitle: slide.title,
        slideContent: slide.content
      } as any)
    }

    console.log(`[Orchestrator] Changed to slide ${slideNumber}: ${slide?.title}`)
  }

  /**
   * Handle "pitched" button click - move to deliberation
   */
  async handlePitched(): Promise<void> {
    console.log('[Orchestrator] Pitch completed, transitioning to deliberation')

    this.state.phase = MeetingPhase.DELIBERATION

    if (this.onPhaseChangeCallback) {
      this.onPhaseChangeCallback(MeetingPhase.DELIBERATION)
    }

    // Generate deliberation conversation
    await this.runDeliberationPhase()
  }

  /**
   * Deliberation phase: Investors discuss amongst themselves
   */
  private async runDeliberationPhase(): Promise<void> {
    console.log('[Orchestrator] Running deliberation phase')

    // TODO: Generate multi-agent conversation
    // For now, skip to verdict
    setTimeout(() => {
      this.runVerdictPhase()
    }, 2000)
  }

  /**
   * Verdict phase: Each investor gives final feedback
   */
  private async runVerdictPhase(): Promise<void> {
    console.log('[Orchestrator] Running verdict phase')

    this.state.phase = MeetingPhase.VERDICT

    if (this.onPhaseChangeCallback) {
      this.onPhaseChangeCallback(MeetingPhase.VERDICT)
    }

    // TODO: Generate verdict from each investor
    // Each investor gives 30-second feedback

    // For now, just end
    setTimeout(() => {
      this.end()
    }, 5000)
  }

  /**
   * End meeting
   */
  async end(): Promise<void> {
    console.log('[Orchestrator] Ending meeting')

    this.state.phase = MeetingPhase.ENDED

    if (this.onPhaseChangeCallback) {
      this.onPhaseChangeCallback(MeetingPhase.ENDED)
    }

    // Clean up
    if (this.stt) {
      this.stt.disconnect()
    }

    // Final stats
    const stats = this.agentPool.getDetailedStats()
    console.log('[Orchestrator] Final stats:', stats)
  }

  /**
   * Helper: Deliver investor message via callback
   */
  private deliverInvestorMessage(message: InvestorMessage): void {
    if (this.onMessageCallback) {
      this.onMessageCallback(message)
    }
  }

  /**
   * Save investor message to database
   */
  private async saveMessage(message: InvestorMessage): Promise<void> {
    await this.supabase.from('pitch_messages').insert({
      pitch_session_id: this.config.sessionId,
      investor_id: message.investorId,
      message: message.message,
      message_type: message.type,
      audio_url: message.audioUrl,
      timestamp: new Date(message.timestamp).toISOString()
    })
  }

  /**
   * Save user message to database
   */
  private async saveUserMessage(transcript: string): Promise<void> {
    await this.supabase.from('pitch_messages').insert({
      pitch_session_id: this.config.sessionId,
      investor_id: null, // User message
      message: transcript,
      message_type: 'user',
      audio_url: null,
      timestamp: new Date().toISOString()
    })
  }

  /**
   * Set callbacks
   */
  onMessage(callback: (message: InvestorMessage) => void): void {
    this.onMessageCallback = callback
  }

  onTranscript(callback: (text: string, isFinal: boolean) => void): void {
    this.onTranscriptCallback = callback
  }

  onPhaseChange(callback: (phase: MeetingPhase) => void): void {
    this.onPhaseChangeCallback = callback
  }

  /**
   * Get difficulty-based parameters
   */
  private getSilenceThreshold(): number {
    const thresholds = {
      easy: 10,
      medium: 6,
      hard: 4,
      brutal: 3
    }
    return thresholds[this.config.difficulty] || 6
  }

  private getMaxInterruptions(): number {
    const limits = {
      easy: 3,
      medium: 5,
      hard: 7,
      brutal: 10
    }
    return limits[this.config.difficulty] || 5
  }

  /**
   * Getters
   */
  get currentState(): OrchestratorState {
    return { ...this.state }
  }

  get currentPhase(): MeetingPhase {
    return this.state.phase
  }
}
