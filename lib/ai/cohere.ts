import { CohereClient } from 'cohere-ai'
import { DECK_ANALYSIS_PROMPT } from './prompts/deck-analysis'
import {
  DECK_ANALYZER_SYSTEM_PROMPT,
  DECK_ANALYZER_USER_PROMPT,
  SPEECH_MENTOR_PROMPT
} from './prompts/deck-analyzer'

const cohere = new CohereClient({
  token: process.env.COHERE_API_KEY!,
})

// Main deck analysis function
export async function analyzeDeckWithCohere(deckText: string): Promise<any> {
  try {
    const response = await cohere.chat({
      model: 'command-r-plus-08-2024', // Latest model with better reasoning
      message: `${DECK_ANALYSIS_PROMPT}\n\n---\n\nDECK CONTENT:\n\n${deckText}`,
      temperature: 0.1, // Very low temp for factual extraction - minimize hallucination
      responseFormat: { type: 'json_object' },
    })

    const analysisText = (response as any).message?.content?.[0]?.text || response.text

    if (!analysisText) {
      throw new Error('No response from Cohere')
    }

    // Parse JSON response
    let analysis
    try {
      analysis = JSON.parse(analysisText)
    } catch (parseError) {
      console.error('Failed to parse AI response:', analysisText)
      throw new Error('AI returned invalid JSON')
    }

    // Validate critical fields are present
    if (!analysis.company_name || analysis.company_name === 'Not found') {
      throw new Error('Could not extract company name from deck')
    }

    return analysis

  } catch (error) {
    console.error('Cohere analysis error:', error)
    throw error
  }
}

// Generate investor questions based on deck analysis
export async function generateInvestorQuestions(
  analysis: any,
  investorPersona: string = 'aggressive'
): Promise<string[]> {
  try {
    const prompt = `Based on this startup pitch deck analysis, generate 10 tough, specific questions a ${investorPersona} VC would ask.

DECK ANALYSIS:
${JSON.stringify(analysis, null, 2)}

REQUIREMENTS:
- Questions must be SPECIFIC to this company (use their actual metrics, claims, market)
- NO generic questions like "tell me about your team"
- Focus on gaps, weak points, unsubstantiated claims
- Each question should challenge the founder
- Use real investor language (CAC, LTV, churn, burn, etc.)
- Ask about what's MISSING from the deck

Return a JSON array of question strings:
["question 1", "question 2", ...]`

    const response = await cohere.chat({
      model: 'command-r-plus-08-2024',
      message: prompt,
      temperature: 0.7, // Higher temp for creative questioning
      responseFormat: { type: 'json_object' },
    })

    const responseText = (response as any).message?.content?.[0]?.text || response.text
    const parsed = JSON.parse(responseText)

    return parsed.questions || parsed

  } catch (error) {
    console.error('Error generating questions:', error)
    return [] // Return empty array on error
  }
}

// Real-time investor response generation
export async function generateInvestorResponse(
  context: {
    investorPersona: string
    conversationHistory: Array<{ speaker: string; message: string }>
    deckAnalysis: any
    founderLastMessage: string
    currentSlide?: number
  }
): Promise<string> {
  try {
    const prompt = `You are ${context.investorPersona} in a live pitch meeting.

CONVERSATION SO FAR:
${context.conversationHistory.map(msg => `${msg.speaker}: ${msg.message}`).join('\n')}

FOUNDER JUST SAID: "${context.founderLastMessage}"

YOUR TASK: Respond naturally as this investor.
- Keep it SHORT (1-2 sentences)
- Ask ONE follow-up question OR challenge a claim OR move conversation forward
- Be realistic - real VCs interrupt, push back, demand specifics
- Use the deck analysis to inform your questions

DECK CONTEXT:
Company: ${context.deckAnalysis.company_name}
Stage: ${context.deckAnalysis.company_stage}
Traction: ${context.deckAnalysis.revenue_arr || 'Not disclosed'} ARR, ${context.deckAnalysis.users_count || 'Unknown'} users

Respond now:`

    const response = await cohere.chat({
      model: 'command-r-plus-08-2024',
      message: prompt,
      temperature: 0.8, // Higher temp for natural conversation
      maxTokens: 100, // Keep responses short
    })

    return (response as any).message?.content?.[0]?.text || response.text || ''

  } catch (error) {
    console.error('Error generating investor response:', error)
    return "Could you clarify that?" // Fallback response
  }
}

// Classify company stage with improved logic
const VALID_STAGES = ['idea', 'pre-seed', 'seed', 'series-a', 'series-b+']

export async function classifyCompanyStage(analysis: any): Promise<string> {
  // If AI already classified it and it's a valid value, use that
  if (analysis.company_stage && VALID_STAGES.includes(analysis.company_stage)) {
    return analysis.company_stage
  }

  // Fallback to metric-based classification
  const revenue = parseMetric(analysis.revenue_arr || '')
  const users = parseMetric(analysis.users_count || '')
  const customers = parseMetric(analysis.customers_count || '')

  // Series A indicators
  if (revenue >= 1000000 || (users >= 100000 && customers >= 1000)) {
    return 'series-a'
  }

  // Seed indicators
  if (revenue >= 100000 || (users >= 10000 && customers >= 100)) {
    return 'seed'
  }

  // Pre-seed indicators
  if (revenue > 0 || users >= 1000 || customers > 0) {
    return 'pre-seed'
  }

  // Check product status
  if (analysis.product_status === 'live' || analysis.product_status === 'beta') {
    return 'pre-seed'
  }

  return 'idea'
}

// Classify founder experience
export function classifyFounderExperience(founderBackgrounds: string): string | null {
  if (!founderBackgrounds || founderBackgrounds === 'Not found' || founderBackgrounds === 'N/A') {
    return null
  }

  const lower = founderBackgrounds.toLowerCase()

  // Serial entrepreneur indicators
  const serialIndicators = [
    'founded',
    'exit',
    'acquired',
    'sold company',
    'serial entrepreneur',
    'previous startup'
  ]
  const serialMatches = serialIndicators.filter(indicator => lower.includes(indicator)).length

  if (serialMatches >= 2 || (lower.includes('exit') || lower.includes('acquired'))) {
    return 'serial'
  }

  // Experienced indicators
  const expIndicators = [
    'founded',
    'ceo',
    'cto',
    'vp',
    'director',
    'head of',
    'lead',
    'google',
    'facebook',
    'amazon',
    'microsoft',
    'stanford',
    'mit',
    'yc',
    'y combinator'
  ]
  const expMatches = expIndicators.filter(indicator => lower.includes(indicator)).length

  if (expMatches >= 2) {
    return 'experienced'
  }

  return 'first-time'
}

// Generate business report summary
export async function generateBusinessReport(analysis: any): Promise<string> {
  try {
    const prompt = `Create a 3-paragraph executive summary of this startup based on their pitch deck analysis.

ANALYSIS DATA:
${JSON.stringify(analysis, null, 2)}

PARAGRAPH 1: What they do (problem, solution, target market)
PARAGRAPH 2: Current traction and business model
PARAGRAPH 3: Key strengths and risks

Be direct, factual, and honest. If data is missing, say so.`

    const response = await cohere.chat({
      model: 'command-r-plus-08-2024',
      message: prompt,
      temperature: 0.5,
      maxTokens: 500,
    })

    return (response as any).message?.content?.[0]?.text || response.text || ''

  } catch (error) {
    console.error('Error generating business report:', error)
    throw error
  }
}

// Expert Deck Analyzer - comprehensive slide-by-slide feedback
export async function analyzeSlideBySlide(
  deckData: {
    company_name: string
    company_stage: string
    industry: string
    slides: Array<{
      slide_number: number
      slide_title: string | null
      extracted_text: string
      key_points: string[]
    }>
  },
  onProgress?: (current: number, total: number, message: string) => void
): Promise<any> {
  // Helper function to estimate tokens
  const estimateTokens = (text: string): number => Math.ceil(text.length / 4)

  try {
    // Debug logging
    console.log('========================================')
    console.log('🔍 DECK ANALYZER DEBUG')
    console.log('========================================')
    console.log('Company:', deckData.company_name)
    console.log('Slides to analyze:', deckData.slides.length)
    console.log('Estimated input tokens:', estimateTokens(JSON.stringify(deckData)))
    console.log('Max output tokens:', 4000)
    console.log('========================================')

    const userPrompt = DECK_ANALYZER_USER_PROMPT(deckData)

    // CRITICAL FIX: Add timeout to prevent indefinite hanging
    const COHERE_TIMEOUT_MS = 60000 // 60 seconds timeout (increased from 30s for better reliability)

    const response = await Promise.race([
      cohere.chat({
        model: 'command-r-plus-08-2024',
        preamble: DECK_ANALYZER_SYSTEM_PROMPT,
        message: userPrompt,
        temperature: 0.3, // Some creativity for suggestions, but mostly factual
        responseFormat: { type: 'json_object' },
        maxTokens: 4000, // Cohere command-r-plus max output is 4096 tokens
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Cohere API timeout after 30s')), COHERE_TIMEOUT_MS)
      )
    ])

    const responseText = (response as any).message?.content?.[0]?.text || response.text

    if (!responseText) {
      throw new Error('No response from Cohere')
    }

    // Validate response completeness
    const looksComplete = responseText.trim().endsWith('}') || responseText.trim().endsWith('"}')
    if (!looksComplete) {
      console.warn('⚠️  Response may be truncated. Last 100 chars:', responseText.slice(-100))
      console.warn('Response length:', responseText.length, 'characters')
      // Continue anyway, but log warning
    }

    console.log('Raw AI response length:', responseText.length)
    console.log('Response ends with:', responseText.slice(-50))

    // Try to parse JSON with error recovery
    let analysis
    try {
      analysis = JSON.parse(responseText)
    } catch (parseError: any) {
      console.error('JSON parse error:', parseError.message)
      console.error('Response preview:', responseText.substring(0, 500))
      console.error('Response tail:', responseText.substring(responseText.length - 500))

      // Try to fix common JSON issues
      let fixedText = responseText
        .replace(/\n/g, '\\n')  // Escape newlines
        .replace(/\r/g, '\\r')  // Escape carriage returns
        .replace(/\t/g, '\\t')  // Escape tabs

      try {
        analysis = JSON.parse(fixedText)
        console.log('JSON fixed and parsed successfully')
      } catch (retryError) {
        // If still fails, extract just the slides array using regex
        console.error('Retry failed, attempting regex extraction')
        const slidesMatch = responseText.match(/"slides"\s*:\s*\[([\s\S]*)\]/)
        if (slidesMatch) {
          try {
            analysis = { slides: JSON.parse('[' + slidesMatch[1] + ']') }
            console.log('Extracted slides array successfully')
          } catch (extractError) {
            const errorContext = {
              parseError: parseError.message,
              responseLength: responseText.length,
              responseStart: responseText.substring(0, 200),
              responseEnd: responseText.slice(-200),
              expectedFormat: 'JSON object with "slides" array',
            }
            console.error('❌ JSON Parse Error Details:', JSON.stringify(errorContext, null, 2))
            throw new Error(`Failed to parse AI response: ${parseError.message}. Response length: ${responseText.length}. Check console for details.`)
          }
        } else {
          // Try to salvage partial slides
          console.warn('⚠️  Attempting to parse partial response...')

          const partialSlides = []
          const slidePattern = /{[\s\S]*?"slide_number":\s*\d+[\s\S]*?}/g
          let match
          while ((match = slidePattern.exec(responseText)) !== null) {
            try {
              const slideObj = JSON.parse(match[0])
              partialSlides.push(slideObj)
            } catch (e) {
              // Skip invalid slides
            }
          }

          if (partialSlides.length > 0) {
            console.log(`✅ Recovered ${partialSlides.length} partial slides`)
            return { slides: partialSlides }
          }

          const errorContext = {
            parseError: parseError.message,
            responseLength: responseText.length,
            responseStart: responseText.substring(0, 200),
            responseEnd: responseText.slice(-200),
            expectedFormat: 'JSON object with "slides" array',
          }
          console.error('❌ JSON Parse Error Details:', JSON.stringify(errorContext, null, 2))
          throw new Error(`Failed to parse AI response: ${parseError.message}. Response length: ${responseText.length}. No valid slides found. Check console for details.`)
        }
      }
    }

    return analysis

  } catch (error) {
    console.error('Deck analyzer error:', error)
    throw error
  }
}

// Speech Mentor - harsh but effective delivery coaching
export async function analyzePitchDelivery(transcript: string, deckContext: string): Promise<any> {
  try {
    const response = await cohere.chat({
      model: 'command-r-plus-08-2024',
      preamble: SPEECH_MENTOR_PROMPT,
      message: `# PITCH TRANSCRIPT\n\n${transcript}\n\n# DECK CONTEXT\n\n${deckContext}\n\nAnalyze this pitch delivery. Be brutally honest. Return JSON with your feedback.`,
      temperature: 0.4, // Personality but not random
      responseFormat: { type: 'json_object' },
    })

    const responseText = (response as any).message?.content?.[0]?.text || response.text

    if (!responseText) {
      throw new Error('No response from Cohere')
    }

    const feedback = JSON.parse(responseText)
    return feedback

  } catch (error) {
    console.error('Speech analysis error:', error)
    throw error
  }
}

// Utility: Parse metrics from strings
function parseMetric(metric: string): number {
  if (!metric || metric === 'Not found' || metric === '...') return 0

  // Remove common prefixes
  const cleaned = metric.toLowerCase().replace(/[^0-9.kmb]/g, '')

  const num = parseFloat(cleaned)
  if (isNaN(num)) return 0

  // Handle suffixes
  if (metric.toLowerCase().includes('b')) return num * 1000000000
  if (metric.toLowerCase().includes('m')) return num * 1000000
  if (metric.toLowerCase().includes('k')) return num * 1000

  return num
}

/**
 * Analyzes slides in chunks to handle large decks
 * Splits deck into batches of 5 slides and processes separately
 */
export async function analyzeSlideBySlideChunked(
  deckData: {
    company_name: string
    company_stage: string
    industry: string
    slides: Array<{
      slide_number: number
      slide_title: string | null
      extracted_text: string
      key_points: string[]
    }>
  },
  onProgress?: (current: number, total: number, message: string) => void
): Promise<any> {
  const CHUNK_SIZE = 2 // Reduced from 3 to 2 for maximum reliability (less data per call)
  const TIMEOUT_MS = 90000 // 90 seconds per chunk (increased from 45s)
  const MAX_RETRIES = 2
  const allSlides: any[] = []

  console.log(`📦 Using chunked analysis for ${deckData.slides.length} slides (${Math.ceil(deckData.slides.length / CHUNK_SIZE)} batches)`)

  for (let i = 0; i < deckData.slides.length; i += CHUNK_SIZE) {
    const chunk = deckData.slides.slice(i, i + CHUNK_SIZE)
    const chunkNum = Math.floor(i / CHUNK_SIZE) + 1
    const totalChunks = Math.ceil(deckData.slides.length / CHUNK_SIZE)

    console.log(`\n📊 Analyzing batch ${chunkNum}/${totalChunks} (slides ${i + 1}-${Math.min(i + CHUNK_SIZE, deckData.slides.length)})...`)

    // Retry logic
    let retries = 0
    let success = false

    while (retries <= MAX_RETRIES && !success) {
      try {
        // Timeout wrapper
        const result = await Promise.race([
          analyzeSlideBySlide({
            ...deckData,
            slides: chunk
          }),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error(`Chunk ${chunkNum} timeout after ${TIMEOUT_MS}ms`)), TIMEOUT_MS)
          )
        ])

        if (result && result.slides) {
          allSlides.push(...result.slides)
          console.log(`✅ Batch ${chunkNum} complete - ${result.slides.length} slides analyzed`)
          success = true

          // Report progress
          if (onProgress) {
            onProgress(allSlides.length, deckData.slides.length, `Analyzed slides ${i + 1}-${Math.min(i + CHUNK_SIZE, deckData.slides.length)}`)
          }
        }
      } catch (error: any) {
        retries++
        console.error(`❌ Batch ${chunkNum} failed (attempt ${retries}/${MAX_RETRIES + 1}):`, error.message)

        if (retries > MAX_RETRIES) {
          console.error(`💥 Batch ${chunkNum} failed after ${MAX_RETRIES + 1} attempts - adding placeholder data`)

          // Add placeholder data for failed slides so analysis can continue
          chunk.forEach((slide) => {
            allSlides.push({
              slide_number: slide.slide_number,
              slide_title: slide.slide_title || `Slide ${slide.slide_number}`,
              first_impression: `Unable to analyze slide "${slide.slide_title}". The analysis timed out. Try re-running or simplifying the content.`,
              rating: 'needs_work' as const,
              strengths: [],
              weaknesses: [{
                issue: 'Analysis timeout',
                why_it_matters: 'The AI analysis exceeded the time limit. This may indicate the slide has complex content or the API was slow.',
                example: slide.extracted_text?.substring(0, 100) + '...',
                what_to_say_instead: 'Try re-running the analysis or simplify the slide content to reduce processing time.'
              }],
              red_flags: [],
              action_items: [{
                priority: 'high' as const,
                action: 'Re-run analysis for this slide',
                why: 'Initial analysis timed out and could not complete',
                example: 'Click "Analyze Again" to retry',
                what_to_say_instead: 'Consider breaking complex slides into multiple simpler slides'
              }],
              // ✅ CRITICAL FIX: Add speaker_notes and visual_guidance so users get coaching content even on failure
              speaker_notes: {
                opening_line: `When presenting slide ${slide.slide_number} ("${slide.slide_title}"), start by clearly stating the main message.`,
                key_points: [
                  'Highlight the primary message or data point',
                  'Use confident body language and maintain eye contact',
                  'Keep the explanation concise and engaging',
                  'Connect this slide to your overall narrative'
                ],
                investor_hooks: [
                  'Emphasize how this relates to market opportunity or traction',
                  'Focus on concrete numbers and validation where applicable',
                  'Address potential investor concerns proactively'
                ],
                transitions: `After covering this slide, smoothly transition to slide ${slide.slide_number + 1} by connecting the key themes.`
              },
              visual_guidance: {
                design_principles: [
                  'Ensure high contrast between text and background for readability',
                  'Use consistent branding (colors, fonts, logo placement)',
                  'Limit text to essential points (aim for < 20 words per slide)',
                  'Use professional imagery that supports your message'
                ],
                common_mistakes: [
                  'Too much text - slides should be visual aids, not documents',
                  'Low-quality or stock images that look generic',
                  'Inconsistent fonts or colors across slides',
                  'Cluttered layout with too many elements competing for attention'
                ],
                examples_done_right: [
                  'Bold, clear headlines that capture the main idea',
                  'High-quality imagery that reinforces the message',
                  'Clean data visualization with clear labels',
                  'Plenty of white space to guide the eye'
                ]
              }
            })
          })

          // ✅ CRITICAL FIX: Call onProgress even on failure!
          // This ensures frontend receives progress updates and doesn't get stuck
          if (onProgress) {
            onProgress(
              allSlides.length,
              deckData.slides.length,
              `⚠️ Slides ${i + 1}-${Math.min(i + CHUNK_SIZE, deckData.slides.length)} analysis failed - continuing...`
            )
          }
        } else {
          console.log(`🔄 Retrying batch ${chunkNum} in 2 seconds...`)
          await new Promise(resolve => setTimeout(resolve, 2000))
        }
      }
    }
  }

  console.log(`\n✅ Chunked analysis complete - ${allSlides.length}/${deckData.slides.length} slides processed`)

  return { slides: allSlides }
}
