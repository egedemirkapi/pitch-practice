import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { CohereClient } from 'cohere-ai'
import { createSupabaseAdminClient } from '@/lib/db/supabase'
import {
  SPEECH_MENTOR_V2_SYSTEM,
  buildCoachingPrompt,
  buildQuizPrompt,
  BusinessContext,
  SlidePhase
} from '@/lib/ai/prompts/speech-mentor-v2'

const cohere = new CohereClient({
  token: process.env.COHERE_API_KEY!,
})

// Use only the fast model for all interactions - conversational speed matters more than deep analysis
const MODEL = 'command-r-08-2024'

export async function POST(req: NextRequest) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const {
      transcript,
      slideNumber,
      slideTitle,
      slideContent,
      conversationHistory,
      isRealTimeCheck,
      silenceDetected,
      slidePhase,
      generateQuiz,
      slideCount,
      deckId
    } = await req.json()

    console.log(`Speech coaching for slide ${slideNumber}: "${slideTitle}"`)
    console.log(`Transcript length: ${transcript?.length || 0}, phase: ${slidePhase}, isRealTimeCheck: ${isRealTimeCheck}`)

    // Fetch business context from the deck
    const supabase = createSupabaseAdminClient()
    const { data: deck, error: deckError } = await supabase
      .from('decks')
      .select('*')
      .eq('id', deckId)
      .single()

    if (deckError || !deck) {
      console.error('Failed to fetch deck:', deckError)
      return NextResponse.json({ error: 'Deck not found' }, { status: 404 })
    }

    // Build business context for AI
    const businessContext: BusinessContext = {
      company_name: deck.company_name || 'Your Company',
      company_stage: deck.company_stage || 'early-stage',
      industry: deck.industry || 'tech',
      revenue_arr: deck.revenue_arr,
      users_count: deck.users_count,
      growth_rate: deck.growth_rate,
      ask_amount: deck.ask_amount,
      founder_experience: deck.founder_experience,
      technical_founder: deck.technical_founder,
      business_model: deck.business_model
    }

    console.log('Business context:', businessContext)

    // --- Quiz generation mode ---
    if (generateQuiz) {
      console.log('Generating quiz...')
      const quizPrompt = buildQuizPrompt(businessContext, slideCount || 0)
      const systemPrompt = SPEECH_MENTOR_V2_SYSTEM(businessContext)

      const quizResponse = await Promise.race([
        cohere.chat({
          model: MODEL,
          message: quizPrompt,
          preamble: systemPrompt,
          temperature: 0.6,
          responseFormat: { type: 'json_object' },
        }),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Quiz generation timeout')), 30000) // Increased from 15s to 30s
        )
      ]) as any

      const quizText = quizResponse.message?.content?.[0]?.text || quizResponse.text
      if (!quizText) throw new Error('No quiz response')

      const quiz = JSON.parse(quizText)
      console.log(`Quiz generated: ${quiz.questions?.length || 0} questions`)
      return NextResponse.json({ quiz })
    }

    // --- Aggressive context management for speed ---
    // For practice/retry phases, skip history entirely - just focus on current attempt
    const phase: SlidePhase = (slidePhase as SlidePhase) || 'introduce'
    const needsHistory = phase === 'introduce' || phase === 'question'
    const trimmedHistory = needsHistory ? (conversationHistory || []).slice(-4) : []

    // Truncate long transcripts to last 300 chars to prevent timeout
    const truncatedTranscript = transcript && transcript.length > 300
      ? '...' + transcript.slice(-300)
      : transcript || ''

    // Build coaching prompt with slidePhase
    const contextMessage = buildCoachingPrompt(
      slideTitle || 'Untitled',
      slideContent,
      truncatedTranscript,
      businessContext,
      isRealTimeCheck,
      silenceDetected || false,
      phase
    )

    console.log(`Using model: ${MODEL}, phase: ${phase}, transcript: ${truncatedTranscript.length} chars, history: ${trimmedHistory.length} msgs`)

    // Call Cohere with business-aware system prompt + timeout
    let response
    try {
      console.log('Calling Cohere API...')
      const systemPrompt = SPEECH_MENTOR_V2_SYSTEM(businessContext)

      const chatOptions: any = {
        model: MODEL,
        message: contextMessage,
        preamble: systemPrompt,
        chatHistory: trimmedHistory,
        temperature: 0.7,
        responseFormat: { type: 'json_object' },
      }

      const coherePromise = cohere.chat(chatOptions)
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Cohere API timeout after 40s')), 40000) // Increased from 20s to 40s for reliability
      )

      response = await Promise.race([coherePromise, timeoutPromise]) as any
      console.log('Cohere API call successful')
    } catch (cohereError: any) {
      console.error('Cohere API error:', cohereError)
      throw cohereError
    }

    const responseText = (response as any).message?.content?.[0]?.text || response.text

    if (!responseText) {
      console.error('No response text from Cohere. Response:', JSON.stringify(response).substring(0, 500))
      throw new Error('No response from coach')
    }

    console.log('Response text length:', responseText.length)

    let coaching
    try {
      coaching = JSON.parse(responseText)

      // Validate required fields
      if (!coaching.action || !coaching.message) {
        console.error('Coaching response missing required fields:', coaching)
        throw new Error('Invalid coaching format')
      }

      // Ensure all fields exist with defaults
      if (!coaching.why) coaching.why = coaching.teaching_point || 'Important for your pitch'
      if (!coaching.fix) coaching.fix = coaching.message
      if (!coaching.next_instruction) coaching.next_instruction = 'Continue practicing'
      if (coaching.let_them_continue === undefined) coaching.let_them_continue = true
      if (coaching.advance_slide === undefined) coaching.advance_slide = false

    } catch (parseError) {
      console.error('Failed to parse coaching response:', responseText.substring(0, 500))
      console.error('Parse error:', parseError)

      // Fallback coaching based on phase
      coaching = {
        action: 'guide',
        message: transcript
          ? `Good effort, but let's refine it. For ${businessContext.company_name}, you need to emphasize your ${businessContext.revenue_arr || businessContext.users_count || 'key metrics'}. Make it specific and powerful.`
          : `Alright, this is the "${slideTitle}" slide for ${businessContext.company_name}. You're a ${businessContext.company_stage} stage ${businessContext.industry} company. Your job: communicate the ONE key message from this slide with absolute conviction. Ready? Go.`,
        why: 'Specificity and conviction win investor attention',
        fix: transcript ? 'Use exact metrics and eliminate weak language' : 'Focus on your strongest data point',
        next_instruction: transcript ? 'Try again with more specific numbers' : 'Start pitching when ready',
        let_them_continue: !transcript,
        advance_slide: false
      }
    }

    console.log(`Coach action: ${coaching.action}, advance_slide: ${coaching.advance_slide}, message: ${coaching.message.substring(0, 100)}`)

    // Build updated conversation history (already trimmed, add new pair)
    const updatedHistory = [
      ...trimmedHistory,
      { role: 'USER', message: contextMessage },
      { role: 'CHATBOT', message: responseText }
    ]

    return NextResponse.json({
      coaching,
      conversationHistory: updatedHistory
    })

  } catch (error: any) {
    console.error('Speech mentor error:', error)
    return NextResponse.json(
      { error: error.message || 'Coaching failed' },
      { status: 500 }
    )
  }
}
