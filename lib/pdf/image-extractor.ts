import { createSupabaseAdminClient } from '@/lib/db/supabase'

/**
 * Convert PDF to images using pdf-poppler or pdf-to-image
 * For now, we'll use a simpler approach with PDF.js canvas rendering
 */

// Validate canvas availability at module level
let canvasModule: any = null
let canvasAvailable = false

async function ensureCanvas() {
  if (canvasModule) return canvasModule

  try {
    console.log('[ImageExtractor] Importing canvas package...')
    canvasModule = await import('canvas')
    canvasAvailable = true
    console.log('[ImageExtractor] ✓ Canvas package loaded successfully')
    return canvasModule
  } catch (error) {
    console.error('[ImageExtractor] ✗ CRITICAL: Canvas package not available')
    console.error('[ImageExtractor] Error:', error)
    console.error('[ImageExtractor] Install canvas with: npm install canvas')
    throw new Error('PDF image extraction requires canvas package. Run: npm install canvas')
  }
}

export async function extractSlideImages(pdfBuffer: ArrayBuffer, deckId: string): Promise<string[]> {
  const supabase = createSupabaseAdminClient()
  const imageUrls: string[] = []
  const errors: string[] = []

  try {
    // Validate canvas is available FIRST
    const { createCanvas } = await ensureCanvas()

    // Dynamic import of pdfjs-dist for server-side rendering
    const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs')

    // Load PDF
    const pdf = await pdfjsLib.getDocument({ data: pdfBuffer }).promise
    const numPages = pdf.numPages

    console.log(`[ImageExtractor] Starting extraction for ${numPages} slides...`)

    // Extract each page as an image
    for (let pageNum = 1; pageNum <= numPages; pageNum++) {
      try {
        const page = await pdf.getPage(pageNum)
        const viewport = page.getViewport({ scale: 2.0 }) // Higher scale for better quality

        const canvas = createCanvas(viewport.width, viewport.height)
        const context = canvas.getContext('2d')

        await page.render({
          canvasContext: context as any,
          viewport: viewport,
        } as any).promise

        // Convert canvas to buffer
        const buffer = canvas.toBuffer('image/png')

        // Upload to Supabase Storage
        const fileName = `slide-${pageNum}.png`
        const filePath = `${deckId}/${fileName}`

        const { data, error } = await supabase.storage
          .from('deck-slides')
          .upload(filePath, buffer, {
            contentType: 'image/png',
            upsert: true
          })

        if (error) {
          console.error(`[ImageExtractor] ✗ Upload failed for slide ${pageNum}:`, error.message)
          errors.push(`Slide ${pageNum}: Upload failed - ${error.message}`)
          imageUrls.push('') // Push empty string to maintain array index
          continue
        }

        // Get public URL
        const { data: urlData } = supabase.storage
          .from('deck-slides')
          .getPublicUrl(filePath)

        if (!urlData.publicUrl) {
          console.error(`[ImageExtractor] ✗ No public URL for slide ${pageNum}`)
          errors.push(`Slide ${pageNum}: No public URL generated`)
          imageUrls.push('')
          continue
        }

        imageUrls.push(urlData.publicUrl)
        console.log(`[ImageExtractor] ✓ Slide ${pageNum}/${numPages} extracted successfully`)

      } catch (slideError: any) {
        console.error(`[ImageExtractor] ✗ Error extracting slide ${pageNum}:`, slideError.message)
        errors.push(`Slide ${pageNum}: ${slideError.message}`)
        imageUrls.push('') // Push empty string to maintain array index
      }
    }

    // Log summary
    const successCount = imageUrls.filter(url => url !== '').length
    console.log(`[ImageExtractor] Summary: ${successCount}/${numPages} slides extracted successfully`)

    if (errors.length > 0) {
      console.error(`[ImageExtractor] Errors encountered:`)
      errors.forEach(err => console.error(`  - ${err}`))
    }

    if (successCount === 0) {
      throw new Error(`Failed to extract any slide images. Check canvas installation and Supabase permissions.`)
    }

    return imageUrls

  } catch (error: any) {
    console.error('[ImageExtractor] CRITICAL ERROR:', error.message)
    console.error('[ImageExtractor] Stack:', error.stack)

    // Don't return empty array silently - throw the error so caller knows extraction failed
    throw new Error(`Image extraction failed: ${error.message}`)
  }
}
