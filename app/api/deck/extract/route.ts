import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseAdminClient } from '@/lib/db/supabase'
import { extractTextFromPDF, getPDFPageCount } from '@/lib/pdf/parser'
import { extractSlideImages } from '@/lib/pdf/image-extractor'

export async function POST(req: NextRequest) {
  let deckId: string | undefined
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json()
    deckId = body.deckId

    if (!deckId) {
      return NextResponse.json({ error: 'Deck ID required' }, { status: 400 })
    }

    const supabase = createSupabaseAdminClient()

    // Get deck from database
    const { data: deck, error: deckError } = await supabase
      .from('decks')
      .select('*')
      .eq('id', deckId)
      .single()

    if (deckError || !deck) {
      return NextResponse.json({ error: 'Deck not found' }, { status: 404 })
    }

    // Download PDF from storage using the stored path
    console.log(`Downloading deck from path: ${deck.file_url}`)

    const { data: fileData, error: downloadError } = await supabase.storage
      .from('pitch-decks')
      .download(deck.file_url)

    if (downloadError) {
      console.error('Supabase download error:', downloadError)
      throw new Error(`Failed to download deck: ${downloadError.message}`)
    }

    if (!fileData) {
      throw new Error('No file data received from storage')
    }

    // Convert Blob to ArrayBuffer
    const arrayBuffer = await fileData.arrayBuffer()

    // Extract text from PDF
    console.log('[Extract API] Extracting text from PDF...')
    const slides = await extractTextFromPDF(arrayBuffer)
    const pageCount = await getPDFPageCount(arrayBuffer)
    console.log(`[Extract API] ✓ Extracted text from ${slides.length} slides`)

    // Extract slide images
    let imageUrls: string[] = []
    let imageExtractionFailed = false

    // CRITICAL FIX: Verify deck-slides bucket exists before attempting extraction
    try {
      console.log('[Extract API] Verifying deck-slides bucket exists...')
      const { data: buckets } = await supabase.storage.listBuckets()
      const hasBucket = buckets?.some(b => b.name === 'deck-slides')

      if (!hasBucket) {
        console.warn('[Extract API] ⚠️  deck-slides bucket does not exist! Attempting to create...')
        const { error: createError } = await supabase.storage.createBucket('deck-slides', {
          public: true,
          fileSizeLimit: 10485760, // 10MB
          allowedMimeTypes: ['image/png', 'image/jpeg', 'image/jpg']
        })

        if (createError) {
          console.error('[Extract API] ✗ Failed to create deck-slides bucket:', createError.message)
          console.error('[Extract API] Image extraction will fail. Please create bucket manually in Supabase.')
          throw new Error(`deck-slides bucket missing: ${createError.message}`)
        }

        console.log('[Extract API] ✅ Created deck-slides bucket successfully')
      } else {
        console.log('[Extract API] ✅ deck-slides bucket exists')
      }
    } catch (bucketError: any) {
      console.error('[Extract API] Bucket verification failed:', bucketError.message)
      // Continue anyway - extraction will handle the error
    }

    try {
      console.log('[Extract API] Extracting slide images...')
      imageUrls = await extractSlideImages(arrayBuffer, deckId)

      const successCount = imageUrls.filter(url => url && url !== '').length
      console.log(`[Extract API] ✓ Extracted ${successCount}/${imageUrls.length} slide images`)

      // Warn about any failed slides
      if (successCount < imageUrls.length) {
        const failedSlides: number[] = []
        imageUrls.forEach((url, index) => {
          if (!url || url === '') {
            failedSlides.push(index + 1)
          }
        })
        console.warn(`[Extract API] ⚠️  Failed to extract images for slides: ${failedSlides.join(', ')}`)
      }

    } catch (imageError: any) {
      console.error('[Extract API] ✗ Image extraction failed:', imageError.message)
      console.error('[Extract API] Slides will display as text-only. Check canvas installation.')
      imageExtractionFailed = true
      // Fill with empty strings so we can still save slides
      imageUrls = new Array(slides.length).fill('')
    }

    // Update deck with page count
    await supabase
      .from('decks')
      .update({ num_slides: pageCount })
      .eq('id', deckId)

    // Save slides to database with image URLs
    const slideRecords = slides.map((slide, index) => ({
      deck_id: deckId,
      slide_number: slide.pageNumber,
      extracted_text: slide.text,
      slide_title: slide.title,
      key_points: slide.keyPoints,
      slide_image_url: imageUrls[index] && imageUrls[index] !== '' ? imageUrls[index] : null,
    }))

    const { error: slidesError } = await supabase
      .from('deck_slides')
      .insert(slideRecords)

    if (slidesError) {
      throw new Error('Failed to save slides')
    }

    return NextResponse.json({
      message: imageExtractionFailed
        ? 'Slides extracted (text-only, image extraction failed)'
        : 'Slides extracted successfully',
      numSlides: slides.length,
      imageExtractionFailed,
      imagesExtracted: imageUrls.filter(url => url && url !== '').length,
    })

  } catch (error: any) {
    console.error('Extraction error details:', {
      message: error.message,
      stack: error.stack,
      deckId
    })
    return NextResponse.json(
      {
        error: error.message || 'Failed to extract deck content',
        details: process.env.NODE_ENV === 'development' ? error.stack : undefined
      },
      { status: 500 }
    )
  }
}
