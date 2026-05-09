'use client'

import { useEffect, useRef, useState } from 'react'

interface PDFSlideRendererProps {
  pdfUrl: string
  pageNumber: number
  onError?: (error: Error) => void
}

export default function PDFSlideRenderer({ pdfUrl, pageNumber, onError }: PDFSlideRendererProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let isMounted = true

    async function renderPDF() {
      if (!canvasRef.current || !pdfUrl) return

      try {
        setLoading(true)
        setError(null)

        // Dynamic import of pdfjs-dist for client-side only
        const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs')

        // Set worker path
        pdfjsLib.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`

        // Load PDF
        const loadingTask = pdfjsLib.getDocument(pdfUrl)
        const pdf = await loadingTask.promise

        if (!isMounted) return

        // Get specific page
        const page = await pdf.getPage(pageNumber)

        if (!isMounted) return

        // Calculate viewport
        const canvas = canvasRef.current
        if (!canvas) return

        const containerWidth = canvas.parentElement?.clientWidth || 800
        const viewport = page.getViewport({ scale: 1 })

        // Scale to fit container
        const scale = containerWidth / viewport.width
        const scaledViewport = page.getViewport({ scale })

        // Set canvas dimensions
        canvas.width = scaledViewport.width
        canvas.height = scaledViewport.height

        // Render PDF page
        const context = canvas.getContext('2d')
        if (!context) {
          throw new Error('Could not get canvas context')
        }

        const renderContext = {
          canvasContext: context,
          viewport: scaledViewport,
        }

        await page.render(renderContext as any).promise

        if (isMounted) {
          setLoading(false)
        }
      } catch (err: any) {
        console.error('PDF rendering error:', err)
        if (isMounted) {
          setError(err.message || 'Failed to render PDF')
          setLoading(false)
          onError?.(err)
        }
      }
    }

    renderPDF()

    return () => {
      isMounted = false
    }
  }, [pdfUrl, pageNumber, onError])

  if (error) {
    return (
      <div className="w-full h-full bg-gray-100 flex items-center justify-center rounded-xl p-8">
        <div className="text-center">
          <p className="text-red-600 font-semibold mb-2">Could not load slide</p>
          <p className="text-sm text-gray-600">{error}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="relative w-full">
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-100 rounded-xl">
          <div className="text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-purple-600 border-t-transparent mb-2"></div>
            <p className="text-sm text-gray-600">Loading slide...</p>
          </div>
        </div>
      )}
      <canvas
        ref={canvasRef}
        className={`w-full rounded-xl shadow-2xl ${loading ? 'opacity-0' : 'opacity-100'} transition-opacity`}
      />
    </div>
  )
}
