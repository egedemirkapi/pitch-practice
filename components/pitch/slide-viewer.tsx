'use client'

import Image from 'next/image'
import { useState, useEffect } from 'react'

interface Slide {
  id: string
  position: number
  title: string
  content?: string
  image_url?: string
}

interface SlideViewerProps {
  slides: Slide[]
  currentSlide: number
  deckId: string
}

export function SlideViewer({ slides, currentSlide, deckId }: SlideViewerProps) {
  const [imageError, setImageError] = useState(false)

  const currentSlideData = slides.find(s => s.position === currentSlide)

  // Reset image error when slide changes
  useEffect(() => {
    setImageError(false)
  }, [currentSlide])

  if (!currentSlideData) {
    return (
      <div className="flex-1 bg-gray-800 rounded-lg border border-gray-700 flex items-center justify-center">
        <p className="text-gray-500">No slide data</p>
      </div>
    )
  }

  return (
    <div className="flex-1 bg-gray-800 rounded-lg border border-gray-700 overflow-hidden">
      {/* Slide header */}
      <div className="px-6 py-4 border-b border-gray-700 bg-gray-850">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-white">{currentSlideData.title}</h2>
          <span className="text-sm text-gray-400">
            Slide {currentSlide} of {slides.length}
          </span>
        </div>
      </div>

      {/* Slide content */}
      <div className="p-6 h-full overflow-auto">
        {currentSlideData.image_url && !imageError ? (
          <div className="flex items-center justify-center h-full">
            <div className="relative w-full max-w-4xl aspect-video bg-white rounded-lg overflow-hidden shadow-lg">
              <Image
                src={currentSlideData.image_url}
                alt={currentSlideData.title}
                fill
                className="object-contain"
                onError={() => setImageError(true)}
              />
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-full text-center">
            <div className="max-w-2xl">
              {currentSlideData.content ? (
                <div className="prose prose-invert">
                  <p className="text-gray-200 text-lg leading-relaxed whitespace-pre-wrap">
                    {currentSlideData.content}
                  </p>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-4">
                  <div className="w-24 h-24 bg-gray-700 rounded-lg flex items-center justify-center">
                    <svg className="w-12 h-12 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                  </div>
                  <p className="text-gray-500">No content available for this slide</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Slide miniatures / navigation */}
      <div className="px-6 py-3 border-t border-gray-700 bg-gray-850">
        <div className="flex gap-2 overflow-x-auto">
          {slides.map(slide => (
            <div
              key={slide.id}
              className={`
                flex-shrink-0 w-20 h-12 rounded border-2 cursor-pointer transition-all
                ${slide.position === currentSlide
                  ? 'border-blue-500 bg-blue-900 bg-opacity-30'
                  : 'border-gray-600 bg-gray-700 hover:border-gray-500'
                }
              `}
              title={slide.title}
            >
              <div className="flex items-center justify-center h-full text-xs text-gray-400">
                {slide.position}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
