import { NextRequest, NextResponse } from 'next/server'
import { extractTextFromPDF, getPDFPageCount } from '@/lib/pdf/parser'

export async function POST(req: NextRequest) {
  try {
    console.log('========== PDF PARSE DEBUG TEST ==========')

    // Get uploaded file from form data
    const formData = await req.formData()
    const file = formData.get('file') as File

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 })
    }

    console.log(`Testing PDF: ${file.name}, size: ${file.size} bytes`)

    // Convert file to ArrayBuffer
    const arrayBuffer = await file.arrayBuffer()
    console.log(`ArrayBuffer size: ${arrayBuffer.byteLength} bytes`)

    // Test page count extraction
    console.log('Step 1: Getting page count...')
    const pageCount = await getPDFPageCount(arrayBuffer)
    console.log(`✓ Page count: ${pageCount}`)

    // Test text extraction
    console.log('Step 2: Extracting text from all pages...')
    const slides = await extractTextFromPDF(arrayBuffer)
    console.log(`✓ Extracted ${slides.length} slides`)

    // Log first slide sample
    if (slides.length > 0) {
      console.log('First slide sample:')
      console.log(`  - Title: ${slides[0].title}`)
      console.log(`  - Text length: ${slides[0].text.length} chars`)
      console.log(`  - Key points: ${slides[0].keyPoints.length}`)
      console.log(`  - Text preview: ${slides[0].text.substring(0, 200)}...`)
    }

    console.log('========== TEST COMPLETE - SUCCESS ==========')

    return NextResponse.json({
      success: true,
      message: 'PDF parsing works!',
      data: {
        fileName: file.name,
        fileSize: file.size,
        pageCount: pageCount,
        slidesExtracted: slides.length,
        slides: slides.map(slide => ({
          pageNumber: slide.pageNumber,
          title: slide.title,
          textLength: slide.text.length,
          textPreview: slide.text.substring(0, 150) + '...',
          keyPointsCount: slide.keyPoints.length,
          keyPoints: slide.keyPoints
        }))
      }
    })

  } catch (error: any) {
    console.error('========== TEST FAILED ==========')
    console.error('Error:', error)
    console.error('Stack:', error.stack)

    return NextResponse.json({
      success: false,
      error: error.message,
      stack: error.stack,
      name: error.name
    }, { status: 500 })
  }
}
