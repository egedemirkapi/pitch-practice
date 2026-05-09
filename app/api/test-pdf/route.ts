import { NextRequest, NextResponse } from 'next/server'

export async function GET(req: NextRequest) {
  try {
    // Test if we can import pdfjs at all
    const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs')

    return NextResponse.json({
      success: true,
      message: 'PDF.js legacy build loaded successfully',
      version: (pdfjsLib as any).version || 'unknown'
    })
  } catch (error: any) {
    return NextResponse.json({
      success: false,
      error: error.message,
      stack: error.stack
    }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    // Create a minimal test PDF in memory
    const testPDFBase64 = 'JVBERi0xLjQKJeLjz9MKMyAwIG9iago8PC9UeXBlL1BhZ2UvTWVkaWFCb3hbMCAwIDYxMiA3OTJdL1BhcmVudCAyIDAgUi9SZXNvdXJjZXM8PC9Gb250PDwvRjEgMSAwIFI+Pj4+L0NvbnRlbnRzIDQgMCBSPj4KZW5kb2JqCjQgMCBvYmoKPDwvTGVuZ3RoIDQ0Pj4Kc3RyZWFtCkJUCi9GMSA0OCBUZgoxIDAgMCAxIDEwMCA3MDAgVG0KKEhlbGxvIFdvcmxkKVRqCkVUCmVuZHN0cmVhbQplbmRvYmoKMSAwIG9iago8PC9UeXBlL0ZvbnQvU3VidHlwZS9UeXBlMS9CYXNlRm9udC9IZWx2ZXRpY2E+PgplbmRvYmoKMiAwIG9iago8PC9UeXBlL1BhZ2VzL0NvdW50IDEvS2lkc1szIDAgUl0+PgplbmRvYmoKNSAwIG9iago8PC9UeXBlL0NhdGFsb2cvUGFnZXMgMiAwIFI+PgplbmRvYmoKdHJhaWxlcgo8PC9TaXplIDYvUm9vdCA1IDAgUj4+CnN0YXJ0eHJlZgozMTYKJSVFT0Y='

    const pdfBuffer = Buffer.from(testPDFBase64, 'base64')

    // Try to parse it
    const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs')

    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(pdfBuffer),
      useSystemFonts: true,
    })

    const pdfDocument = await loadingTask.promise
    const numPages = pdfDocument.numPages

    const page = await pdfDocument.getPage(1)
    const textContent = await page.getTextContent()

    const text = textContent.items
      .map((item: any) => item.str || '')
      .join(' ')

    return NextResponse.json({
      success: true,
      numPages,
      extractedText: text,
      message: 'PDF parsing works!'
    })
  } catch (error: any) {
    return NextResponse.json({
      success: false,
      error: error.message,
      stack: error.stack,
      name: error.name
    }, { status: 500 })
  }
}
