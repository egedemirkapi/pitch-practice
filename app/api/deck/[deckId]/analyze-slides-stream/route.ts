import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseAdminClient } from '@/lib/db/supabase'
import { analyzeSlideBySlide, analyzeSlideBySlideChunked } from '@/lib/ai/cohere'
import { analyzeSlideImage } from '@/lib/ai/vision-analyzer'
import { suggestImagesForSlide } from '@/lib/ai/image-suggester'
import { factCheckSlide } from '@/lib/ai/fact-checker'

type ProgressStage = 'expert_analysis' | 'vision' | 'images' | 'facts' | 'complete' | 'error'

interface ProgressEvent {
  stage: ProgressStage
  progress: number
  current: number
  total: number
  message: string
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ deckId: string }> }
) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return new Response('Unauthorized', { status: 401 })
    }

    const { deckId } = await params
    const supabase = createSupabaseAdminClient()

    // Create a readable stream for SSE
    const encoder = new TextEncoder()
    const stream = new ReadableStream({
      async start(controller) {
        // Helper to send progress events
        const sendProgress = (event: ProgressEvent) => {
          const data = `data: ${JSON.stringify(event)}\n\n`
          controller.enqueue(encoder.encode(data))
        }

        try {
          // Get deck
          const { data: deck, error: deckError } = await supabase
            .from('decks')
            .select('company_name, company_stage, industry')
            .eq('id', deckId)
            .single()

          if (deckError || !deck) {
            sendProgress({
              stage: 'error',
              progress: 0,
              current: 0,
              total: 0,
              message: 'Deck not found'
            })
            controller.close()
            return
          }

          // Get slides
          const { data: slides, error: slidesError } = await supabase
            .from('deck_slides')
            .select('id, slide_number, slide_title, extracted_text, key_points, slide_image_url')
            .eq('deck_id', deckId)
            .order('slide_number', { ascending: true })

          if (slidesError || !slides || slides.length === 0) {
            sendProgress({
              stage: 'error',
              progress: 0,
              current: 0,
              total: 0,
              message: 'No slides found'
            })
            controller.close()
            return
          }

          console.log(`[SSE] Analyzing ${slides.length} slides for ${deck.company_name}...`)

          // ========================================
          // Phase 1: Expert Analysis (25% of total progress)
          // ========================================

          sendProgress({
            stage: 'expert_analysis',
            progress: 5,
            current: 0,
            total: slides.length,
            message: 'Starting expert analysis...'
          })

          const shouldChunk = slides.length > 7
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

            if (shouldChunk) {
              // Use chunked analysis with progress callbacks
              const totalChunks = Math.ceil(slides.length / 5)

              analysis = await analyzeSlideBySlideChunked(deckData, (current, total, message) => {
                const chunkProgress = 5 + (current / total) * 45 // 5% to 50%
                sendProgress({
                  stage: 'expert_analysis',
                  progress: chunkProgress,
                  current,
                  total,
                  message
                })
              })
            } else {
              // Small deck - single analysis
              analysis = await analyzeSlideBySlide(deckData)
              sendProgress({
                stage: 'expert_analysis',
                progress: 50,
                current: slides.length,
                total: slides.length,
                message: `Analyzed all ${slides.length} slides`
              })
            }

            console.log(`[SSE] Expert analysis complete. ${analysis?.slides?.length || 0} slides analyzed.`)

            if (!analysis || !analysis.slides || !Array.isArray(analysis.slides)) {
              throw new Error('AI returned invalid analysis format')
            }

          } catch (aiError: any) {
            console.error('[SSE] AI analysis failed:', aiError.message)
            sendProgress({
              stage: 'error',
              progress: 0,
              current: 0,
              total: 0,
              message: `Analysis failed: ${aiError.message}`
            })
            controller.close()
            return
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
          // Phase 2: Enhanced Analysis (50% to 100%)
          // Vision = 50-65%, Images = 65-85%, Facts = 85-100%
          // ========================================

          console.log('[SSE] Running vision analysis, image suggestions, and fact-checking...')

          const totalSlides = slides.length
          let completedVision = 0
          let completedImages = 0
          let completedFacts = 0

          // Process each slide's enhancements IN PARALLEL for better performance
          const enhancedAnalysisPromises = slides.map(async (slide: any, index: number) => {
            const slideData: any = {
              slide_id: slide.id,
              vision_analysis: null,
              image_suggestions: null,
              fact_checks: null
            }

            // Helper function to add timeout to promises
            const withTimeout = <T>(promise: Promise<T>, timeoutMs: number, defaultValue: T): Promise<T> => {
              return Promise.race([
                promise,
                new Promise<T>((resolve) =>
                  setTimeout(() => {
                    console.log(`[SSE] Timeout after ${timeoutMs}ms, returning default`)
                    resolve(defaultValue)
                  }, timeoutMs)
                )
              ])
            }

            // Run all three enhancements IN PARALLEL with timeouts
            try {
              const [visionResult, imageSuggestions, factChecks] = await Promise.all([
                // Vision Analysis (15s timeout)
                slide.slide_image_url
                  ? withTimeout(
                      analyzeSlideImage(
                        slide.slide_image_url,
                        slide.slide_title || `Slide ${slide.slide_number}`,
                        slide.slide_number
                      ).catch(err => {
                        console.error(`[SSE] Vision analysis failed for slide ${slide.slide_number}:`, err)
                        return null
                      }),
                      15000,
                      null
                    )
                  : Promise.resolve(null),

                // Image Suggestions (20s timeout)
                withTimeout(
                  suggestImagesForSlide(
                    slide.slide_title || `Slide ${slide.slide_number}`,
                    slide.extracted_text,
                    null // Will be populated after vision completes, but we run in parallel
                  ).catch(err => {
                    console.error(`[SSE] Image suggestions failed for slide ${slide.slide_number}:`, err)
                    return null
                  }),
                  20000,
                  null
                ),

                // Fact-Checking (5s timeout)
                withTimeout(
                  factCheckSlide(
                    slide.extracted_text,
                    slide.slide_number,
                    deck.company_name || 'Unknown'
                  ).catch(err => {
                    console.error(`[SSE] Fact-checking failed for slide ${slide.slide_number}:`, err)
                    return []
                  }),
                  5000,
                  []
                )
              ])

              // Assign results
              slideData.vision_analysis = visionResult
              if (visionResult) completedVision++

              slideData.image_suggestions = imageSuggestions
              if (imageSuggestions) completedImages++

              slideData.fact_checks = factChecks && factChecks.length > 0 ? factChecks : null
              if (factChecks && factChecks.length > 0) completedFacts++

              // Send progress after completion
              sendProgress({
                stage: 'vision',
                progress: 50 + ((index + 1) / totalSlides) * 50,
                current: index + 1,
                total: totalSlides,
                message: `Enhanced slide ${index + 1}/${totalSlides}...`
              })

            } catch (err) {
              console.error(`[SSE] Enhancement failed for slide ${slide.slide_number}:`, err)
            }

            return slideData
          })

          // Wait for all enhancements to complete
          const enhancedResults = await Promise.all(enhancedAnalysisPromises)

          console.log(`[SSE] Enhanced analysis complete:`, {
            vision: completedVision,
            images: completedImages,
            facts: completedFacts
          })

          // ========================================
          // Update Database - WAIT FOR COMPLETION
          // ========================================

          console.log('[SSE] Saving enhancements to database...')

          // Update all slides with proper error tracking
          const updatePromises = enhancedResults.map(async (result) => {
            const { error } = await supabase
              .from('deck_slides')
              .update({
                vision_analysis: result.vision_analysis,
                image_suggestions: result.image_suggestions,
                fact_checks: result.fact_checks,
              })
              .eq('id', result.slide_id)

            if (error) {
              console.error(`[SSE] ❌ Failed to update slide ${result.slide_id}:`, error.message)
              return { success: false, slide_id: result.slide_id, error }
            }

            console.log(`[SSE] ✅ Updated slide ${result.slide_id} successfully`)
            return { success: true, slide_id: result.slide_id }
          })

          const updateResults = await Promise.all(updatePromises)
          const successCount = updateResults.filter(r => r.success).length
          const failedUpdates = updateResults.filter(r => !r.success)

          if (failedUpdates.length > 0) {
            console.error(`[SSE] ${failedUpdates.length} database updates failed`)
          }

          console.log(`[SSE] Database updates complete: ${successCount}/${enhancedResults.length} successful`)

          // ✅ CRITICAL FIX: Merge enhancements into analysis object before sending to UI
          console.log('[SSE] Merging enhancements into analysis object...')
          enhancedResults.forEach((enhanced) => {
            const slideIndex = slides.findIndex(s => s.id === enhanced.slide_id)
            if (slideIndex !== -1 && analysis.slides[slideIndex]) {
              analysis.slides[slideIndex].vision_analysis = enhanced.vision_analysis
              analysis.slides[slideIndex].image_suggestions = enhanced.image_suggestions
              analysis.slides[slideIndex].fact_checks = enhanced.fact_checks
            }
          })
          console.log('[SSE] ✅ Enhancements merged successfully')

          // ✅ NOW send completion (DB writes are done)
          sendProgress({
            stage: 'complete',
            progress: 100,
            current: totalSlides,
            total: totalSlides,
            message: `Analysis complete! ${successCount}/${enhancedResults.length} slides saved`
          })

          // Send final analysis data WITH enhancements merged
          const finalData = `data: ${JSON.stringify({
            type: 'analysis',
            data: { slides: analysis.slides } // Now includes vision_analysis, image_suggestions, fact_checks!
          })}\n\n`
          controller.enqueue(encoder.encode(finalData))

          console.log('[SSE] Stream complete')
          controller.close()

        } catch (error: any) {
          console.error('[SSE] Stream error:', error)
          const errorEvent = `data: ${JSON.stringify({
            stage: 'error',
            progress: 0,
            current: 0,
            total: 0,
            message: error.message || 'An error occurred'
          })}\n\n`
          controller.enqueue(encoder.encode(errorEvent))
          controller.close()
        }
      }
    })

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    })

  } catch (error: any) {
    console.error('[SSE] Request error:', error)
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    })
  }
}
