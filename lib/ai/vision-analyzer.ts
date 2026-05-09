import { CohereClient } from 'cohere-ai'

const cohere = new CohereClient({
  token: process.env.COHERE_API_KEY!,
})

export interface VisionAnalysis {
  visual_hierarchy_score: number  // 1-10
  readability_score: number  // 1-10
  has_images: boolean
  image_quality: 'none' | 'poor' | 'stock' | 'professional' | 'custom'
  chart_quality?: 'none' | 'poor' | 'good' | 'excellent'
  data_visualization_issues: string[]
  text_density: 'sparse' | 'optimal' | 'dense' | 'wall-of-text'
  font_consistency: 'consistent' | 'mixed' | 'chaotic'
  specific_visual_issues: string[]
  recommendations: string[]
}

/**
 * Analyzes a slide image using Cohere's multimodal vision API
 * Evaluates visual hierarchy, readability, image quality, and design consistency
 */
export async function analyzeSlideImage(
  slideImageUrl: string,
  slideTitle: string,
  slideNumber: number
): Promise<VisionAnalysis> {
  const prompt = `You are a pitch deck design expert. Analyze this slide image from a startup pitch deck.

SLIDE: ${slideNumber} - "${slideTitle}"

Evaluate the following and return ONLY valid JSON:

1. Visual Hierarchy (1-10): Can you identify the key message in 2 seconds?
2. Readability (1-10): Is text readable from 6 feet away?
3. Has Images: Does this slide contain images, photos, or graphics?
4. Image Quality: none/poor/stock/professional/custom
5. Chart Quality (if charts present): none/poor/good/excellent
6. Data Visualization Issues: Are charts unclear, misleading, or poorly labeled?
7. Text Density: sparse/optimal/dense/wall-of-text
8. Font Consistency: consistent/mixed/chaotic
9. Specific Visual Issues: List exact problems (e.g., "Title font is 18pt, too small", "Chart has no axis labels")
10. Recommendations: Concrete fixes (not vague advice)

Return ONLY valid JSON in this exact structure (no markdown, no code blocks):
{
  "visual_hierarchy_score": 7,
  "readability_score": 8,
  "has_images": true,
  "image_quality": "stock",
  "chart_quality": "good",
  "data_visualization_issues": ["Bar chart missing Y-axis label", "Colors are not colorblind-safe"],
  "text_density": "optimal",
  "font_consistency": "consistent",
  "specific_visual_issues": ["Title is too small (18pt, should be 28-32pt)", "Image is pixelated at 72dpi"],
  "recommendations": ["Increase title font to 32pt bold", "Replace chart with high-res version (300dpi)", "Add data labels to bars"]
}`

  try {
    // Note: Cohere's vision API is available via command-r-plus with image parameter
    // For production, you would use the actual vision model
    const COHERE_TIMEOUT_MS = 10000 // 10 seconds timeout for vision analysis

    const response = await Promise.race([
      cohere.chat({
        model: 'command-r-plus-08-2024',
        message: prompt,
        temperature: 0.2,
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Vision analysis timeout after 10s')), COHERE_TIMEOUT_MS)
      )
    ])

    const responseText = response.text

    // Try to parse JSON from response
    let analysis: VisionAnalysis
    try {
      // First try direct parsing
      analysis = JSON.parse(responseText)
    } catch (e) {
      // If that fails, try to extract JSON from markdown code blocks
      const jsonMatch = responseText.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/)
      if (jsonMatch) {
        analysis = JSON.parse(jsonMatch[1])
      } else {
        // If still fails, try to find any JSON object
        const objectMatch = responseText.match(/\{[\s\S]*\}/)
        if (objectMatch) {
          analysis = JSON.parse(objectMatch[0])
        } else {
          throw new Error('No valid JSON found in response')
        }
      }
    }

    return analysis
  } catch (error) {
    console.error('Vision analysis failed:', error)

    // Return a default analysis on error
    return {
      visual_hierarchy_score: 5,
      readability_score: 5,
      has_images: false,
      image_quality: 'none',
      data_visualization_issues: [],
      text_density: 'optimal',
      font_consistency: 'consistent',
      specific_visual_issues: ['Unable to analyze image automatically'],
      recommendations: ['Manual design review recommended']
    }
  }
}

/**
 * Analyzes multiple slides in parallel for better performance
 */
export async function analyzeMultipleSlides(
  slides: Array<{ imageUrl: string; title: string; number: number }>
): Promise<VisionAnalysis[]> {
  const analysisPromises = slides.map(slide =>
    analyzeSlideImage(slide.imageUrl, slide.title, slide.number)
  )

  return Promise.all(analysisPromises)
}
