import { useState } from 'react'
import PDFSlideRenderer from './PDFSlideRenderer'

interface Slide {
  slide_number: number
  slide_title: string | null
  extracted_text: string
  key_points: string[]
  slide_image_url?: string | null
}

interface SlideViewerProps {
  slide: Slide
  totalSlides: number
  pdfUrl?: string | null
}

export default function SlideViewer({ slide, totalSlides, pdfUrl }: SlideViewerProps) {
  const [pdfError, setPdfError] = useState(false)

  return (
    <div className="relative bg-white rounded-xl shadow-2xl overflow-hidden" style={{ aspectRatio: '16/9' }}>
      {/* Try to show PDF slide first, fallback to styled text */}
      {pdfUrl && !pdfError ? (
        <PDFSlideRenderer
          pdfUrl={pdfUrl}
          pageNumber={slide.slide_number}
          onError={() => setPdfError(true)}
        />
      ) : slide.slide_image_url ? (
        <img
          src={slide.slide_image_url}
          alt={`Slide ${slide.slide_number}`}
          className="w-full h-full object-contain"
        />
      ) : (
        /* Beautiful text-based slide representation */
        <div className="w-full h-full bg-gradient-to-br from-slate-50 to-blue-50 p-12 flex flex-col justify-center">
          {/* Slide Title */}
          <h1 className="text-4xl md:text-5xl font-bold text-gray-900 mb-8 leading-tight">
            {slide.slide_title || 'Untitled Slide'}
          </h1>

          {/* Slide Content */}
          {slide.extracted_text && (
            <div className="text-xl md:text-2xl text-gray-700 leading-relaxed mb-6 whitespace-pre-wrap">
              {slide.extracted_text.split('\n').slice(0, 5).map((line, idx) => (
                <p key={idx} className="mb-3">
                  {line}
                </p>
              ))}
            </div>
          )}

          {/* Key Points as Bullets */}
          {slide.key_points && slide.key_points.length > 0 && (
            <ul className="space-y-3 mt-4">
              {slide.key_points.slice(0, 4).map((point, idx) => (
                <li key={idx} className="flex items-start gap-3">
                  <span className="text-blue-600 text-2xl flex-shrink-0">•</span>
                  <span className="text-lg text-gray-800">{point}</span>
                </li>
              ))}
            </ul>
          )}

          {/* Slide Number Indicator */}
          <div className="absolute bottom-6 right-6 text-sm text-gray-400 font-semibold">
            {slide.slide_number} / {totalSlides}
          </div>
        </div>
      )}
    </div>
  )
}
