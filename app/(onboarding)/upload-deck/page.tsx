'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useUser } from '@clerk/nextjs'

export default function UploadDeckPage() {
  const router = useRouter()
  const { user } = useUser()
  const [file, setFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState<string>('')
  const [error, setError] = useState<string>('')

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0]
    if (selectedFile) {
      if (selectedFile.type !== 'application/pdf') {
        setError('Please upload a PDF file')
        return
      }
      if (selectedFile.size > 50 * 1024 * 1024) {
        setError('File size must be less than 50MB')
        return
      }
      setFile(selectedFile)
      setError('')
    }
  }

  const handleUpload = async () => {
    if (!file) return

    setUploading(true)
    setError('')

    try {
      // Step 1: Upload to Supabase Storage
      setProgress('Uploading your deck...')

      const formData = new FormData()
      formData.append('file', file)
      formData.append('userId', user?.id || '')

      const uploadResponse = await fetch('/api/deck/upload', {
        method: 'POST',
        body: formData,
      })

      if (!uploadResponse.ok) {
        throw new Error('Failed to upload deck')
      }

      const { deckId } = await uploadResponse.json()

      // Step 2: Extract text and images from PDF
      setProgress('Analyzing your deck... Extracting slides...')

      const extractResponse = await fetch('/api/deck/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deckId }),
      })

      if (!extractResponse.ok) {
        throw new Error('Failed to extract deck content')
      }

      // Step 3: Analyze with AI
      setProgress('Understanding your business... This may take a minute...')

      const analyzeResponse = await fetch('/api/deck/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deckId }),
      })

      if (!analyzeResponse.ok) {
        throw new Error('Failed to analyze deck')
      }

      // Redirect to business report confirmation
      router.push(`/confirm-report?deckId=${deckId}`)

    } catch (err: any) {
      setError(err.message || 'Something went wrong')
      setUploading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-6">
      <div className="max-w-2xl w-full bg-white rounded-2xl shadow-2xl p-8">
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold mb-2">Welcome to PitchPractice.ai!</h1>
          <p className="text-lg text-gray-600">
            Upload your pitch deck to get started
          </p>
        </div>

        {!uploading ? (
          <div>
            <div className="border-4 border-dashed border-gray-300 rounded-xl p-12 text-center hover:border-blue-400 transition-colors">
              <input
                type="file"
                accept="application/pdf"
                onChange={handleFileChange}
                className="hidden"
                id="file-upload"
              />
              <label
                htmlFor="file-upload"
                className="cursor-pointer flex flex-col items-center"
              >
                <svg
                  className="w-16 h-16 text-gray-400 mb-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                  />
                </svg>
                <p className="text-xl font-semibold mb-2">
                  {file ? file.name : 'Click to upload your pitch deck'}
                </p>
                <p className="text-sm text-gray-500">
                  PDF up to 50MB
                </p>
              </label>
            </div>

            {error && (
              <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
                {error}
              </div>
            )}

            {file && !error && (
              <div className="mt-6">
                <button
                  onClick={handleUpload}
                  className="w-full bg-blue-600 text-white py-4 px-6 rounded-lg font-semibold text-lg hover:bg-blue-700 transition-colors"
                >
                  Analyze My Deck
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="py-12">
            <div className="text-center mb-6">
              <div className="inline-block animate-spin rounded-full h-16 w-16 border-4 border-blue-600 border-t-transparent"></div>
            </div>
            <p className="text-xl font-semibold text-center text-gray-700">
              {progress}
            </p>
            <div className="mt-6 bg-gray-200 rounded-full h-2 overflow-hidden">
              <div className="bg-blue-600 h-full animate-pulse" style={{ width: '60%' }}></div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
