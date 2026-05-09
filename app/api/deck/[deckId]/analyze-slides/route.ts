import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseAdminClient } from '@/lib/db/supabase'
import { analyzeSlideBySlide, analyzeSlideBySlideChunked } from '@/lib/ai/cohere'
import { analyzeSlideImage } from '@/lib/ai/vision-analyzer'
import { suggestImagesForSlide } from '@/lib/ai/image-suggester'
import { factCheckSlide } from '@/lib/ai/fact-checker'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ deckId: string }> }
) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { deckId } = await params
    const supabase = createSupabaseAdminClient()

    // Get deck
    const { data: deck, error: deckError } = await supabase
      .from('decks')
      .select('company_name, company_stage, industry')
      .eq('id', deckId)
      .single()

    if (deckError || !deck) {
      return NextResponse.json({ error: 'Deck not found' }, { status: 404 })
    }

    // Get slides (including image URLs for vision analysis)
    const { data: slides, error: slidesError } = await supabase
      .from('deck_slides')
      .select('id, slide_number, slide_title, extracted_text, key_points, slide_image_url')
      .eq('deck_id', deckId)
      .order('slide_number', { ascending: true })

    if (slidesError || !slides || slides.length === 0) {
      return NextResponse.json({ error: 'No slides found' }, { status: 404 })
    }

    console.log(`Analyzing ${slides.length} slides for ${deck.company_name}...`)

    // Run expert analysis (use chunking for large decks to stay within token limits)
    const shouldChunk = slides.length > 7 // More than 7 slides requires chunking
    let analysis

    try {
      const deckData = {
        company_name: deck.company_name || 'Unknown',
        company_stage: deck.company_stage || 'unknown',
        industry: deck.industry || 'unknown',
        slides: slides.map(s => ({
          slide_number: s.slide_number,
          slide_title: s.slide_title,
          extracted_text: s.extracted_text,
          key_points: s.key_points || []
        }))
      }

      analysis = shouldChunk
        ? await analyzeSlideBySlideChunked(deckData)
        : await analyzeSlideBySlide(deckData)

      console.log(`Analysis complete. Generated feedback for ${analysis?.slides?.length || 0} slides.`)

      // Validate response structure
      if (!analysis || !analysis.slides || !Array.isArray(analysis.slides)) {
        console.error('Invalid analysis structure:', JSON.stringify(analysis).substring(0, 200))
        throw new Error('AI returned invalid analysis format')
      }

    } catch (aiError: any) {
      console.error('AI analysis failed:', aiError.message)
      throw new Error(`Analysis failed: ${aiError.message}`)
    }

    // Track API usage
    await supabase.from('api_usage').insert({
      user_id: userId,
      service: 'cohere',
      operation: 'deck-analyzer',
      tokens_used: Math.ceil(slides.reduce((sum, s) => sum + s.extracted_text.length, 0) / 4),
      estimated_cost: 0.005,
    })

    // ========================================
    // Phase 3: Vision Analysis + Image Suggestions + Fact-Checking
    // ========================================

    console.log('Running vision analysis, image suggestions, and fact-checking...')

    // Process each slide in parallel
    const enhancedAnalysisPromises = slides.map(async (slide: any) => {
      const slideData: any = {
        slide_id: slide.id,
        vision_analysis: null,
        image_suggestions: null,
        fact_checks: null,
      }

      try {
        // 1. Vision Analysis (if slide has an image)
        if (slide.slide_image_url) {
          console.log(`Running vision analysis on slide ${slide.slide_number}`)
          const visionResult = await analyzeSlideImage(
            slide.slide_image_url,
            slide.slide_title || `Slide ${slide.slide_number}`,
            slide.slide_number
          )
          slideData.vision_analysis = visionResult
        }

        // 2. Image Suggestions (check if slide needs better imagery)
        console.log(`Checking image suggestions for slide ${slide.slide_number}`)
        const imageSuggestions = await suggestImagesForSlide(
          slide.slide_title || `Slide ${slide.slide_number}`,
          slide.extracted_text,
          slideData.vision_analysis
        )
        if (imageSuggestions) {
          slideData.image_suggestions = imageSuggestions
        }

        // 3. Fact-Checking (extract and verify claims)
        console.log(`Running fact-check on slide ${slide.slide_number}`)
        const factChecks = await factCheckSlide(
          slide.extracted_text,
          slide.slide_number,
          deck.company_name || 'Unknown'
        )
        if (factChecks.length > 0) {
          slideData.fact_checks = factChecks
        }

      } catch (enhancementError) {
        console.error(`Enhancement failed for slide ${slide.slide_number}:`, enhancementError)
        // Continue even if one enhancement fails
      }

      return slideData
    })

    const enhancedResults = await Promise.all(enhancedAnalysisPromises)

    // Store enhanced analysis in database
    for (const result of enhancedResults) {
      const updateData: any = {
        vision_analyzed_at: new Date().toISOString(),
      }

      if (result.vision_analysis) {
        updateData.vision_analysis = result.vision_analysis
      }
      if (result.image_suggestions) {
        updateData.image_suggestions = result.image_suggestions
      }
      if (result.fact_checks) {
        updateData.fact_checks = result.fact_checks
      }

      await supabase
        .from('deck_slides')
        .update(updateData)
        .eq('id', result.slide_id)
    }

    console.log('Enhanced analysis complete and stored!')

    return NextResponse.json({
      message: 'Deck analysis complete with vision, images, and fact-checks',
      analysis,
      enhanced: {
        vision_analyzed: enhancedResults.filter(r => r.vision_analysis).length,
        images_suggested: enhancedResults.filter(r => r.image_suggestions).length,
        facts_checked: enhancedResults.filter(r => r.fact_checks).length,
      }
    })

  } catch (error: any) {
    console.error('Deck analyzer error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to analyze deck' },
      { status: 500 }
    )
  }
}
