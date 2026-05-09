// pdf-parse v2 - server-side PDF text extraction
// Loaded at runtime by Node.js via serverExternalPackages config
const { PDFParse } = require('pdf-parse')

export interface ExtractedSlide {
  pageNumber: number
  text: string
  title: string | null
  keyPoints: string[]
}

export async function extractTextFromPDF(pdfBuffer: ArrayBuffer): Promise<ExtractedSlide[]> {
  try {
    console.log('Starting PDF text extraction with pdf-parse v2...')

    const buffer = Buffer.from(pdfBuffer)
    const parser = new PDFParse({ data: buffer })
    const result = await parser.getText()

    console.log(`PDF has ${result.total} pages`)

    const slides: ExtractedSlide[] = []

    for (const page of result.pages) {
      const pageText = page.text || ''
      console.log(`Page ${page.num}: ${pageText.length} characters`)

      // Extract title (first substantial line)
      const lines = pageText.split(/\n+/).filter((line: string) => line.trim().length > 0)
      const title = lines.length > 0 ? lines[0].substring(0, 100).trim() : `Slide ${page.num}`

      // Extract key points (bullet-like lines)
      const keyPoints = lines
        .slice(1)
        .filter((line: string) => {
          const trimmed = line.trim()
          return (
            trimmed.length > 5 &&
            trimmed.length < 150 &&
            (trimmed.startsWith('•') ||
             trimmed.startsWith('-') ||
             trimmed.startsWith('*') ||
             /^[0-9]+\./.test(trimmed))
          )
        })
        .map((line: string) => line.replace(/^[•\-*0-9\.]+\s*/, '').trim())
        .slice(0, 5)

      slides.push({
        pageNumber: page.num,
        text: pageText.trim() || `Slide ${page.num} appears to be empty or image-only`,
        title: title || `Slide ${page.num}`,
        keyPoints
      })
    }

    console.log(`Successfully extracted ${slides.length} slides`)
    return slides

  } catch (error) {
    console.error('Error extracting text from PDF:', error)
    throw new Error(`Failed to extract text from PDF: ${error instanceof Error ? error.message : 'Unknown error'}`)
  }
}

export async function getPDFPageCount(pdfBuffer: ArrayBuffer): Promise<number> {
  try {
    const buffer = Buffer.from(pdfBuffer)
    const parser = new PDFParse({ data: buffer })
    const result = await parser.getText()
    return result.total
  } catch (error) {
    console.error('Error getting PDF page count:', error)
    throw new Error('Failed to get PDF page count')
  }
}
