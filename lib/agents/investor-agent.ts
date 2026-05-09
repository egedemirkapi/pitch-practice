import { CohereClient } from 'cohere-ai'
import {
  buildInvestorSystemPrompt,
  InvestorPromptConfig,
  INVESTOR_PERSONAS
} from '@/lib/ai/prompts/investor-prompts'

const cohere = new CohereClient({
  token: process.env.COHERE_API_KEY!
})

// Use the fast model for real-time responses
const MODEL = 'command-r-08-2024'

export interface InvestorProfile {
  id: string
  name: string
  personality_type: string
  expertise_areas: string[]
  interrupt_tendency: number // 1-10 scale
  challenge_level: number // 1-10 scale
  voice_id: string
}

export interface MeetingContext {
  deckId: string
  companyName: string
  companyStage: string
  industry: string
  founderExperience: string
  currentSlide: number
  slideTitle: string
  slideContent: string
  conversationHistory: any[]
  businessMetrics: {
    revenue_arr?: number
    users_count?: number
    growth_rate?: number
    ask_amount?: number
  }
}

export interface TriggerAnalysis {
  hasBuzzwords: boolean
  hasVagueMetrics: boolean
  dodgingQuestion: boolean
  contradictsPrevious: boolean
  unrealisticClaim: boolean
  reasons: string[]
}

export interface AgentThought {
  investorId: string
  investorName: string
  shouldInterrupt: boolean
  urgency: number // 0-10 scale
  message: string | null
  reasoning: string
  triggers: TriggerAnalysis
  timestamp: number
}

/**
 * InvestorAgent - Individual AI investor with distinct personality
 *
 * Core capabilities:
 * - Real-time thinking while founder speaks
 * - Trigger detection (buzzwords, vague metrics, dodging)
 * - Urgency calculation for interruptions
 * - Context-aware question generation
 * - Personality-driven responses
 */
export class InvestorAgent {
  private profile: InvestorProfile
  private context: MeetingContext
  private lastInterruptionTime: number = 0
  private totalSpeakingTime: number = 0
  private interruptionCount: number = 0

  // Buzzwords that trigger skepticism
  private static readonly BUZZWORDS = [
    'revolutionary', 'game-changing', 'disruptive', 'paradigm shift',
    'massive market', 'huge opportunity', 'exponential growth',
    'first mover', 'no competition', 'viral', 'hockey stick',
    'AI-powered', 'blockchain', 'web3', 'metaverse', 'synergy'
  ]

  // Vague metric indicators
  private static readonly VAGUE_METRICS = [
    'growing fast', 'strong traction', 'good engagement',
    'lots of interest', 'positive feedback', 'significant growth',
    'impressive results', 'many users', 'substantial revenue',
    'rapidly expanding', 'tremendous potential'
  ]

  constructor(profile: InvestorProfile, context: MeetingContext) {
    this.profile = profile
    this.context = context
  }

  /**
   * Main thinking function - called when founder speaks
   * Runs in parallel with other investors
   */
  async think(
    transcript: string,
    slideNumber: number,
    isFinal: boolean = true
  ): Promise<AgentThought> {
    // Only process final transcripts for interruption decisions
    if (!isFinal) {
      return this.createNonInterruptThought()
    }

    const timestamp = Date.now()

    // Analyze transcript for trigger words/patterns
    const triggers = this.analyzeTriggers(transcript)

    // Calculate urgency to interrupt (0-10 scale)
    let urgency = this.calculateUrgency(triggers, transcript, timestamp)

    // Apply personality modifiers
    urgency = this.applyPersonalityModifiers(urgency, triggers)

    // Check if we should interrupt
    const shouldInterrupt = this.shouldInterruptNow(urgency, timestamp)

    // Generate response if interrupting
    let message: string | null = null
    let reasoning = 'No interruption needed'

    if (shouldInterrupt) {
      message = await this.generateResponse(transcript, triggers, slideNumber)
      reasoning = `Interrupting due to: ${triggers.reasons.join(', ')}`
      this.lastInterruptionTime = timestamp
      this.interruptionCount++
    }

    return {
      investorId: this.profile.id,
      investorName: this.profile.name,
      shouldInterrupt,
      urgency,
      message,
      reasoning,
      triggers,
      timestamp
    }
  }

  /**
   * Called when 6 seconds of silence detected
   * Investor can ask a question about current slide or previous content
   */
  async onSilence(slideNumber: number): Promise<AgentThought | null> {
    const timestamp = Date.now()

    // Decide if this investor wants to speak (based on personality)
    const speakProbability = this.profile.interrupt_tendency / 10
    const shouldSpeak = Math.random() < speakProbability

    if (!shouldSpeak) {
      return null
    }

    // Generate a thoughtful question about the slide
    const message = await this.generateSilenceQuestion(slideNumber)

    return {
      investorId: this.profile.id,
      investorName: this.profile.name,
      shouldInterrupt: false, // Not an interruption, polite question
      urgency: 3, // Lower urgency for silence-based questions
      message,
      reasoning: 'Asking question after silence',
      triggers: this.createEmptyTriggers(),
      timestamp
    }
  }

  /**
   * Analyze transcript for interruption triggers
   */
  private analyzeTriggers(transcript: string): TriggerAnalysis {
    const lowerTranscript = transcript.toLowerCase()
    const reasons: string[] = []

    // Check for buzzwords
    const hasBuzzwords = InvestorAgent.BUZZWORDS.some(word => {
      if (lowerTranscript.includes(word.toLowerCase())) {
        reasons.push(`Buzzword detected: "${word}"`)
        return true
      }
      return false
    })

    // Check for vague metrics
    const hasVagueMetrics = InvestorAgent.VAGUE_METRICS.some(phrase => {
      if (lowerTranscript.includes(phrase)) {
        reasons.push(`Vague metric: "${phrase}"`)
        return true
      }
      return false
    })

    // Check if dodging a question (look for evasive language)
    const dodgingIndicators = ['well', 'um', 'you know', 'so basically', 'let me think']
    const dodgingQuestion = dodgingIndicators.some(indicator => {
      if (lowerTranscript.startsWith(indicator)) {
        reasons.push('Evasive answer detected')
        return true
      }
      return false
    })

    // Check for unrealistic claims (simplified heuristic)
    const unrealisticClaim = /\d+[%]|trillion|billion|million/.test(lowerTranscript) &&
      (lowerTranscript.includes('market') || lowerTranscript.includes('revenue'))
    if (unrealisticClaim) {
      reasons.push('Large claim needs verification')
    }

    // TODO: Check for contradictions with previous statements
    const contradictsPrevious = false

    return {
      hasBuzzwords,
      hasVagueMetrics,
      dodgingQuestion,
      contradictsPrevious,
      unrealisticClaim,
      reasons
    }
  }

  /**
   * Calculate base urgency score (0-10)
   */
  private calculateUrgency(
    triggers: TriggerAnalysis,
    transcript: string,
    timestamp: number
  ): number {
    let urgency = 0

    // Buzzwords add urgency
    if (triggers.hasBuzzwords) {
      urgency += 3
    }

    // Vague metrics add urgency (especially for analytical investors)
    if (triggers.hasVagueMetrics) {
      urgency += this.profile.personality_type === 'analytical' ? 5 : 3
    }

    // Dodging questions is critical
    if (triggers.dodgingQuestion) {
      urgency += 8
    }

    // Unrealistic claims
    if (triggers.unrealisticClaim) {
      urgency += 4
    }

    // Contradictions are critical
    if (triggers.contradictsPrevious) {
      urgency += 9
    }

    return Math.min(urgency, 10)
  }

  /**
   * Apply personality-specific modifiers to urgency
   */
  private applyPersonalityModifiers(urgency: number, triggers: TriggerAnalysis): number {
    // Aggressive investors have lower threshold
    if (this.profile.personality_type === 'aggressive') {
      urgency += 2
    }

    // Analytical investors care more about numbers
    if (this.profile.personality_type === 'analytical' && triggers.hasVagueMetrics) {
      urgency += 2
    }

    // Apply challenge level multiplier
    const challengeMultiplier = this.profile.challenge_level / 10
    urgency *= challengeMultiplier

    return Math.min(urgency, 10)
  }

  /**
   * Decide if we should interrupt now
   */
  private shouldInterruptNow(urgency: number, timestamp: number): boolean {
    // Must exceed threshold based on interrupt tendency
    const threshold = 10 - this.profile.interrupt_tendency
    if (urgency < threshold) {
      return false
    }

    // Minimum 15 seconds between interruptions
    const timeSinceLastInterrupt = timestamp - this.lastInterruptionTime
    if (timeSinceLastInterrupt < 15000) {
      return false
    }

    // Don't interrupt too frequently
    if (this.interruptionCount > 5) {
      return false // Max 5 interruptions per investor per session
    }

    return true
  }

  /**
   * Generate AI response for interruption
   */
  private async generateResponse(
    transcript: string,
    triggers: TriggerAnalysis,
    slideNumber: number
  ): Promise<string> {
    try {
      // Build system prompt with investor personality
      const promptConfig = this.getPromptConfig()
      const systemPrompt = buildInvestorSystemPrompt(promptConfig, {
        companyStage: this.context.companyStage,
        founderExperience: this.context.founderExperience,
        industry: this.context.industry,
        deckInsights: {}
      })

      // Build user prompt with context
      const userPrompt = this.buildInterruptionPrompt(transcript, triggers, slideNumber)

      // Call Cohere with timeout
      const response = await Promise.race([
        cohere.chat({
          model: MODEL,
          preamble: systemPrompt,
          message: userPrompt,
          temperature: 0.7,
          maxTokens: 150, // Keep responses short
          responseFormat: { type: 'json_object' }
        }),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('AI response timeout')), 5000)
        )
      ]) as any

      const responseText = response.message?.content?.[0]?.text || response.text
      if (!responseText) {
        throw new Error('No response from AI')
      }

      const parsed = JSON.parse(responseText)
      return parsed.message || parsed.question || 'Can you elaborate on that?'

    } catch (error) {
      console.error('[InvestorAgent] Response generation failed:', error)
      // Fallback to template-based responses
      return this.getFallbackResponse(triggers)
    }
  }

  /**
   * Generate question after silence
   */
  private async generateSilenceQuestion(slideNumber: number): Promise<string> {
    try {
      const promptConfig = this.getPromptConfig()
      const systemPrompt = buildInvestorSystemPrompt(promptConfig, {
        companyStage: this.context.companyStage,
        founderExperience: this.context.founderExperience,
        industry: this.context.industry,
        deckInsights: {}
      })

      const userPrompt = `The founder just finished presenting "${this.context.slideTitle}" (slide ${slideNumber}).

Slide content: ${this.context.slideContent}

Ask ONE specific, pointed question about this slide or the overall pitch so far. Be direct.

Respond in JSON format:
{
  "question": "your question here"
}`

      const response = await Promise.race([
        cohere.chat({
          model: MODEL,
          preamble: systemPrompt,
          message: userPrompt,
          temperature: 0.7,
          maxTokens: 100,
          responseFormat: { type: 'json_object' }
        }),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('AI response timeout')), 5000)
        )
      ]) as any

      const responseText = response.message?.content?.[0]?.text || response.text
      const parsed = JSON.parse(responseText)
      return parsed.question || 'Can you tell me more about that?'

    } catch (error) {
      console.error('[InvestorAgent] Silence question generation failed:', error)
      return this.getGenericQuestion()
    }
  }

  /**
   * Build interruption prompt for AI
   */
  private buildInterruptionPrompt(
    transcript: string,
    triggers: TriggerAnalysis,
    slideNumber: number
  ): string {
    const triggerContext = triggers.reasons.length > 0
      ? `You detected: ${triggers.reasons.join(', ')}`
      : 'You want to interrupt'

    return `The founder just said: "${transcript}"

Current slide: "${this.context.slideTitle}" (slide ${slideNumber} of the pitch)

${triggerContext}

INTERRUPT them with ONE short, direct question or challenge. Be confrontational but professional.

Respond in JSON format:
{
  "message": "your interruption here (1-2 sentences max)"
}`
  }

  /**
   * Get prompt configuration based on investor personality
   */
  private getPromptConfig(): InvestorPromptConfig {
    // Map database personality to prompt config
    const personaMap: Record<string, typeof INVESTOR_PERSONAS[keyof typeof INVESTOR_PERSONAS]> = {
      'aggressive': INVESTOR_PERSONAS.AGGRESSIVE_VC,
      'analytical': INVESTOR_PERSONAS.ANALYTICAL_VC,
      'skeptical': INVESTOR_PERSONAS.SKEPTICAL_OPERATOR,
      'visionary': INVESTOR_PERSONAS.VISIONARY_DEMANDING,
      'traction': INVESTOR_PERSONAS.TRACTION_FOCUSED
    }

    const persona = personaMap[this.profile.personality_type] || INVESTOR_PERSONAS.ANALYTICAL_VC

    return persona
  }

  /**
   * Fallback responses if AI fails
   */
  private getFallbackResponse(triggers: TriggerAnalysis): string {
    if (triggers.hasBuzzwords) {
      return "Hold on - what does that actually mean in practical terms?"
    }
    if (triggers.hasVagueMetrics) {
      return "Can you give me specific numbers on that?"
    }
    if (triggers.dodgingQuestion) {
      return "You didn't answer my question. Let me ask again..."
    }
    return "Can you back that up with data?"
  }

  /**
   * Generic questions for silence
   */
  private getGenericQuestion(): string {
    const questions = [
      "What's driving your growth?",
      "How do you differentiate from competitors?",
      "What's your customer acquisition cost?",
      "Can you walk me through your unit economics?",
      "What are your retention metrics?"
    ]
    return questions[Math.floor(Math.random() * questions.length)]
  }

  /**
   * Helper methods
   */
  private createNonInterruptThought(): AgentThought {
    return {
      investorId: this.profile.id,
      investorName: this.profile.name,
      shouldInterrupt: false,
      urgency: 0,
      message: null,
      reasoning: 'Interim transcript, waiting for final',
      triggers: this.createEmptyTriggers(),
      timestamp: Date.now()
    }
  }

  private createEmptyTriggers(): TriggerAnalysis {
    return {
      hasBuzzwords: false,
      hasVagueMetrics: false,
      dodgingQuestion: false,
      contradictsPrevious: false,
      unrealisticClaim: false,
      reasons: []
    }
  }

  /**
   * Getters
   */
  get interruptionHistory() {
    return {
      count: this.interruptionCount,
      lastTime: this.lastInterruptionTime,
      speakingTime: this.totalSpeakingTime
    }
  }

  get profile_info() {
    return this.profile
  }
}
