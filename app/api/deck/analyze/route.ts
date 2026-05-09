import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseAdminClient } from '@/lib/db/supabase'
import {
  analyzeDeckWithCohere,
  classifyCompanyStage,
  classifyFounderExperience,
  generateBusinessReport
} from '@/lib/ai/cohere'

export async function POST(req: NextRequest) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { deckId } = await req.json()

    if (!deckId) {
      return NextResponse.json({ error: 'Deck ID required' }, { status: 400 })
    }

    const supabase = createSupabaseAdminClient()

    // Get deck and slides from database
    const { data: deck, error: deckError } = await supabase
      .from('decks')
      .select('*')
      .eq('id', deckId)
      .single()

    if (deckError || !deck) {
      return NextResponse.json({ error: 'Deck not found' }, { status: 404 })
    }

    const { data: slides, error: slidesError } = await supabase
      .from('deck_slides')
      .select('*')
      .eq('deck_id', deckId)
      .order('slide_number', { ascending: true })

    if (slidesError || !slides || slides.length === 0) {
      return NextResponse.json({ error: 'No slides found' }, { status: 404 })
    }

    // Combine all slide text with slide titles and key points
    const fullDeckText = slides
      .map((slide) => {
        let slideText = `\n=== SLIDE ${slide.slide_number} ===\n`
        if (slide.slide_title) {
          slideText += `Title: ${slide.slide_title}\n`
        }
        slideText += `Content:\n${slide.extracted_text}\n`
        if (slide.key_points && slide.key_points.length > 0) {
          slideText += `Key Points:\n${slide.key_points.map((p: string) => `- ${p}`).join('\n')}\n`
        }
        return slideText
      })
      .join('\n')

    console.log(`Analyzing deck with ${slides.length} slides, ${fullDeckText.length} characters`)

    // Analyze with Cohere - enhanced AI analysis
    const analysis = await analyzeDeckWithCohere(fullDeckText)

    // Classify stage and founder experience with improved logic
    const companyStage = await classifyCompanyStage(analysis)
    const founderExperience = classifyFounderExperience(
      analysis.founder_backgrounds || ''
    )

    // Generate executive summary
    const businessReport = await generateBusinessReport(analysis)

    // Sanitize AI output - convert "Not found" strings to null, fix types
    const sanitize = (val: any) => (!val || val === 'Not found' || val === 'N/A') ? null : val
    const sanitizeBool = (val: any) => {
      if (typeof val === 'boolean') return val
      if (val === true || val === 'true' || val === 'yes' || val === 'Yes') return true
      if (val === false || val === 'false' || val === 'no' || val === 'No') return false
      return null
    }

    // Update deck with comprehensive analysis
    const { error: updateError } = await supabase
      .from('decks')
      .update({
        company_name: sanitize(analysis.company_name),
        company_stage: companyStage,
        industry: sanitize(analysis.industry),
        business_model: sanitize(analysis.business_model),
        revenue_arr: sanitize(analysis.revenue_arr),
        users_count: sanitize(analysis.users_count),
        growth_rate: sanitize(analysis.growth_rate),
        ask_amount: sanitize(analysis.ask_amount),
        ask_purpose: sanitize(analysis.ask_purpose),
        founder_names: sanitize(analysis.founder_names),
        founder_experience: founderExperience,
        technical_founder: sanitizeBool(analysis.technical_founder),
        business_report: {
          ...analysis,
          summary: businessReport,
          analyzed_at: new Date().toISOString()
        },
        analysis_complete: true,
      })
      .eq('id', deckId)

    if (updateError) {
      console.error('Database update error:', updateError)
      throw new Error('Failed to save analysis')
    }

    // Track API usage
    await supabase.from('api_usage').insert({
      user_id: deck.user_id,
      service: 'cohere',
      operation: 'deck-analysis',
      tokens_used: Math.ceil(fullDeckText.length / 4), // Rough estimate
      estimated_cost: 0.002, // Increased estimate for better analysis
    })

    console.log(`Analysis complete for deck ${deckId}: ${analysis.company_name} (${companyStage})`)

    return NextResponse.json({
      message: 'Deck analyzed successfully',
      analysis: {
        ...analysis,
        company_stage: companyStage,
        founder_experience: founderExperience,
        summary: businessReport
      },
    })

  } catch (error: any) {
    console.error('Analysis error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to analyze deck' },
      { status: 500 }
    )
  }
}
