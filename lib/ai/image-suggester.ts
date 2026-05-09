import { VisionAnalysis } from './vision-analyzer'
import { CohereClient } from 'cohere-ai'

const cohere = new CohereClient({
  token: process.env.COHERE_API_KEY!,
})

export interface ImageSuggestion {
  trigger_reason: 'no_image' | 'poor_quality_image' | 'enhances_message'
  relevance_score: number  // 1-10, only suggest if >= 7
  search_query: string
  why_images_matter: string  // AI explanation of why these images are important
  image_types: string[]  // AI-suggested types of images needed
  suggested_images: Array<{
    url: string
    thumbnail_url: string
    photographer: string
    photographer_url: string
    description: string
  }>
}

/**
 * Uses AI to analyze slide and determine what images would be most impactful
 * Returns intelligent recommendations with reasoning
 */
async function analyzeImageNeeds(
  title: string,
  content: string
): Promise<{
  score: number
  reason: string
  why_images_matter: string
  image_types: string[]
  search_keywords: string[]
}> {
  const prompt = `You are a pitch deck visual strategy expert. Analyze this slide and determine what images would make it more compelling to VCs.

SLIDE TITLE: "${title}"

SLIDE CONTENT:
${content}

Consider:
- What emotion or message needs visual support?
- What data or concepts need visualization?
- What industry-specific imagery would resonate with investors?
- Is this slide type (Problem, Solution, Traction, Team, etc.) better with or without images?

Return ONLY valid JSON in this exact format (no markdown, no code blocks):
{
  "relevance_score": 8,
  "reason": "Why images would help this slide",
  "why_images_matter": "Specific explanation of visual strategy for this slide",
  "image_types": ["chart showing market size", "before/after comparison", "product screenshot"],
  "search_keywords": ["SaaS dashboard analytics", "business growth chart", "team collaboration"]
}`

  try {
    const COHERE_TIMEOUT_MS = 10000 // 10 seconds timeout for image analysis

    const response = await Promise.race([
      cohere.chat({
        model: 'command-r-plus-08-2024',
        message: prompt,
        temperature: 0.3,
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Image analysis timeout after 10s')), COHERE_TIMEOUT_MS)
      )
    ])

    const responseText = response.text

    // Parse JSON response
    let analysis
    try {
      analysis = JSON.parse(responseText)
    } catch (e) {
      // Try to extract JSON from markdown
      const jsonMatch = responseText.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/)
      if (jsonMatch) {
        analysis = JSON.parse(jsonMatch[1])
      } else {
        const objectMatch = responseText.match(/\{[\s\S]*\}/)
        if (objectMatch) {
          analysis = JSON.parse(objectMatch[0])
        } else {
          throw new Error('No valid JSON in AI response')
        }
      }
    }

    return {
      score: analysis.relevance_score || 5,
      reason: analysis.reason || 'Would benefit from visual elements',
      why_images_matter: analysis.why_images_matter || 'Visual elements enhance message',
      image_types: analysis.image_types || [],
      search_keywords: analysis.search_keywords || []
    }
  } catch (error) {
    console.error('[ImageSuggester] AI analysis failed, using fallback:', error)

    // Better fallback - score based on slide type
    const titleLower = title.toLowerCase()
    let score = 6  // Changed from 5 to 6 (above new threshold)

    if (titleLower.includes('problem') || titleLower.includes('solution')) {
      score = 8
    } else if (titleLower.includes('team') || titleLower.includes('market') || titleLower.includes('traction')) {
      score = 7
    } else if (titleLower.includes('product') || titleLower.includes('demo')) {
      score = 8
    }

    console.log(`[ImageSuggester] Fallback score for "${title}": ${score}/10`)

    return {
      score,
      reason: 'Fallback: Using heuristic-based scoring',
      why_images_matter: 'Visual elements can strengthen the message and improve retention',
      image_types: ['relevant professional imagery'],
      search_keywords: [titleLower.split(' ').filter(w => w.length > 3).slice(0, 2).join(' ')]
    }
  }
}

/**
 * Searches Unsplash for relevant images
 */
async function searchUnsplash(query: string, count: number = 5, retrySimpler: boolean = true): Promise<any[]> {
  if (!process.env.UNSPLASH_ACCESS_KEY) {
    console.error('[Unsplash] CRITICAL: UNSPLASH_ACCESS_KEY not configured in .env.local')
    return []
  }

  try {
    console.log(`[Unsplash] Searching for: "${query}"`)

    const response = await fetch(
      `https://api.unsplash.com/search/photos?query=${encodeURIComponent(query)}&per_page=${count}&orientation=landscape`,
      {
        headers: {
          'Authorization': `Client-ID ${process.env.UNSPLASH_ACCESS_KEY}`
        }
      }
    )

    if (!response.ok) {
      const errorText = await response.text().catch(() => 'Unknown error')
      console.error(`[Unsplash] API error ${response.status}:`, errorText)

      // Retry with simpler query if it contains spaces
      if (retrySimpler && query.includes(' ')) {
        const simpleQuery = query.split(' ')[0]
        console.log(`[Unsplash] Retrying with simpler query: "${simpleQuery}"`)
        return searchUnsplash(simpleQuery, count, false)
      }

      return []
    }

    const data = await response.json()
    const results = data.results || []

    console.log(`[Unsplash] Found ${results.length} images for "${query}"`)

    return results.map((img: any) => ({
      url: img.urls.regular,
      thumbnail_url: img.urls.small,
      photographer: img.user.name,
      photographer_url: img.user.links.html,
      description: img.description || img.alt_description || 'No description'
    }))
  } catch (error: any) {
    console.error('[Unsplash] Search exception:', error.message)
    return []
  }
}

/**
 * Suggests images for a slide ONLY when necessary
 * Returns null if slide already has good imagery or doesn't need images
 * Uses AI to provide intelligent, contextual recommendations
 */
export async function suggestImagesForSlide(
  slideTitle: string,
  slideContent: string,
  visionAnalysis: VisionAnalysis | null
): Promise<ImageSuggestion | null> {
  console.log(`\n[ImageSuggester] ========================================`)
  console.log(`[ImageSuggester] Starting analysis for: "${slideTitle}"`)

  // RULE 1: Don't suggest if slide already has good images
  if (visionAnalysis?.has_images &&
      visionAnalysis.image_quality !== 'poor' &&
      visionAnalysis.image_quality !== 'none') {
    console.log(`[ImageSuggester] ✓ Slide already has good images (${visionAnalysis.image_quality}), skipping`)
    return null
  }

  // RULE 2: Use AI to analyze what images would be most impactful
  const aiAnalysis = await analyzeImageNeeds(slideTitle, slideContent)

  console.log(`[ImageSuggester] AI relevance score for "${slideTitle}": ${aiAnalysis.score}/10`)

  if (aiAnalysis.score < 5) {  // Lowered from 7 to 5 for more suggestions
    console.log(`[ImageSuggester] Score below threshold (5), skipping`)
    return null  // Image wouldn't add significant value
  }

  // RULE 3: Search for relevant images using AI-generated keywords
  // Try multiple search queries for better results
  let images: any[] = []

  console.log(`[ImageSuggester] Searching Unsplash with keywords:`, aiAnalysis.search_keywords)

  for (const keyword of aiAnalysis.search_keywords.slice(0, 2)) {
    const results = await searchUnsplash(keyword, 3)
    images.push(...results)
    if (images.length >= 5) break
  }

  // Deduplicate and limit to 5
  const uniqueImages = images
    .filter((img, index, self) =>
      index === self.findIndex(i => i.url === img.url)
    )
    .slice(0, 5)

  if (uniqueImages.length === 0) {
    console.log(`[ImageSuggester] ✗ No images found from Unsplash, skipping`)
    return null  // No suitable images found
  }

  console.log(`[ImageSuggester] ✓ Found ${uniqueImages.length} unique images`)

  // Determine trigger reason
  let trigger_reason: 'no_image' | 'poor_quality_image' | 'enhances_message'
  if (!visionAnalysis?.has_images) {
    trigger_reason = 'no_image'
  } else if (visionAnalysis.image_quality === 'poor') {
    trigger_reason = 'poor_quality_image'
  } else {
    trigger_reason = 'enhances_message'
  }

  const suggestion = {
    trigger_reason,
    relevance_score: aiAnalysis.score,
    search_query: aiAnalysis.search_keywords[0] || slideTitle,
    why_images_matter: aiAnalysis.why_images_matter,
    image_types: aiAnalysis.image_types,
    suggested_images: uniqueImages
  }

  console.log(`[ImageSuggester] ✓ Returning ${uniqueImages.length} images with score ${aiAnalysis.score}/10`)
  console.log(`[ImageSuggester] ========================================\n`)

  return suggestion
}

/**
 * Suggests images for multiple slides in parallel
 */
export async function suggestImagesForMultipleSlides(
  slides: Array<{
    title: string
    content: string
    visionAnalysis: VisionAnalysis | null
  }>
): Promise<(ImageSuggestion | null)[]> {
  const suggestionPromises = slides.map(slide =>
    suggestImagesForSlide(slide.title, slide.content, slide.visionAnalysis)
  )

  return Promise.all(suggestionPromises)
}
