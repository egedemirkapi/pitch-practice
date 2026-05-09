'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'

interface Investor {
  id: string
  name: string
  title: string
  firm: string
  personality_type: string
  investment_thesis: string
  expertise_areas: string[]
  stage_preference: string[]
  deepgram_voice_id: string
  interrupt_tendency: number
  challenge_level: number
}

export default function InvestorsPage() {
  const router = useRouter()
  const [investors, setInvestors] = useState<Investor[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedInvestors, setSelectedInvestors] = useState<Set<string>>(new Set())

  useEffect(() => {
    fetchInvestors()
  }, [])

  const fetchInvestors = async () => {
    try {
      const response = await fetch('/api/investors')
      if (response.ok) {
        const data = await response.json()
        setInvestors(data.investors || [])
      }
    } catch (err) {
      console.error('Failed to fetch investors:', err)
    } finally {
      setLoading(false)
    }
  }

  const toggleInvestor = (id: string) => {
    const newSelected = new Set(selectedInvestors)
    if (newSelected.has(id)) {
      newSelected.delete(id)
    } else {
      if (newSelected.size < 3) { // Max 3 investors
        newSelected.add(id)
      } else {
        alert('You can select up to 3 investors for your pitch session')
      }
    }
    setSelectedInvestors(newSelected)
  }

  const getPersonalityColor = (type: string) => {
    switch (type) {
      case 'aggressive': return 'red'
      case 'analytical': return 'blue'
      case 'skeptical': return 'orange'
      case 'visionary-but-demanding': return 'purple'
      case 'numbers-and-traction-focused': return 'green'
      default: return 'gray'
    }
  }

  const getPersonalityEmoji = (type: string) => {
    switch (type) {
      case 'aggressive': return '🔥'
      case 'analytical': return '📊'
      case 'skeptical': return '🤨'
      case 'visionary-but-demanding': return '🚀'
      case 'numbers-and-traction-focused': return '📈'
      default: return '💼'
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-4 border-blue-600 border-t-transparent mb-4"></div>
          <p className="text-gray-600">Loading investors...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 py-8 px-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <Link href="/dashboard" className="text-blue-600 hover:text-blue-800 mb-4 inline-block">
            ← Back to Dashboard
          </Link>
          <h1 className="text-4xl font-bold text-gray-900 mb-2">Choose Your Investors</h1>
          <p className="text-gray-600">
            Select 1-3 AI investors to pitch to. Each has a unique personality, voice, and questioning style.
          </p>
        </div>

        {/* Selection Info */}
        {selectedInvestors.size > 0 && (
          <div className="mb-6 bg-blue-100 border-2 border-blue-300 rounded-xl p-4">
            <p className="text-blue-900 font-semibold">
              {selectedInvestors.size} investor{selectedInvestors.size > 1 ? 's' : ''} selected
            </p>
            <button
              onClick={() => router.push(`/pitch?investors=${Array.from(selectedInvestors).join(',')}`)}
              className="mt-2 px-6 py-2 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 transition-colors"
            >
              Start Pitch Session →
            </button>
          </div>
        )}

        {/* Investors Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {investors.map((investor) => {
            const color = getPersonalityColor(investor.personality_type)
            const emoji = getPersonalityEmoji(investor.personality_type)
            const isSelected = selectedInvestors.has(investor.id)

            return (
              <div
                key={investor.id}
                onClick={() => toggleInvestor(investor.id)}
                className={`bg-white rounded-xl shadow-lg p-6 cursor-pointer transition-all hover:shadow-xl border-4 ${
                  isSelected ? `border-${color}-500` : 'border-transparent'
                }`}
              >
                {/* Header */}
                <div className="flex items-start justify-between mb-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-3xl">{emoji}</span>
                      <h3 className="text-xl font-bold">{investor.name}</h3>
                    </div>
                    <p className="text-sm text-gray-600">{investor.title}</p>
                    <p className="text-sm font-semibold text-gray-700">{investor.firm}</p>
                  </div>
                  {isSelected && (
                    <div className={`w-8 h-8 bg-${color}-500 rounded-full flex items-center justify-center`}>
                      <span className="text-white font-bold">✓</span>
                    </div>
                  )}
                </div>

                {/* Investment Thesis */}
                <p className="text-sm text-gray-700 mb-4 italic">
                  "{investor.investment_thesis}"
                </p>

                {/* Metrics */}
                <div className="space-y-2 mb-4">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-600">Challenge Level:</span>
                    <div className="flex gap-1">
                      {Array.from({ length: 10 }).map((_, i) => (
                        <div
                          key={i}
                          className={`w-2 h-4 rounded ${
                            i < investor.challenge_level ? `bg-${color}-500` : 'bg-gray-200'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-600">Interrupt Tendency:</span>
                    <div className="flex gap-1">
                      {Array.from({ length: 10 }).map((_, i) => (
                        <div
                          key={i}
                          className={`w-2 h-4 rounded ${
                            i < investor.interrupt_tendency ? `bg-${color}-500` : 'bg-gray-200'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                {/* Expertise */}
                <div className="mb-4">
                  <p className="text-xs font-semibold text-gray-600 mb-2">Expertise:</p>
                  <div className="flex flex-wrap gap-2">
                    {investor.expertise_areas.slice(0, 3).map((area, idx) => (
                      <span
                        key={idx}
                        className={`text-xs px-2 py-1 bg-${color}-100 text-${color}-800 rounded-full`}
                      >
                        {area}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Stage Preference */}
                <div>
                  <p className="text-xs font-semibold text-gray-600 mb-2">Invests in:</p>
                  <div className="flex flex-wrap gap-2">
                    {investor.stage_preference.map((stage, idx) => (
                      <span
                        key={idx}
                        className="text-xs px-2 py-1 bg-gray-100 text-gray-700 rounded-full"
                      >
                        {stage}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        {investors.length === 0 && (
          <div className="text-center py-12">
            <p className="text-gray-600 mb-4">No investors found. Please seed the database first.</p>
            <button
              onClick={async () => {
                try {
                  const response = await fetch('/api/admin/seed-investors', { method: 'POST' })
                  if (response.ok) {
                    fetchInvestors()
                    alert('Investors seeded successfully!')
                  }
                } catch (err) {
                  console.error('Seed failed:', err)
                }
              }}
              className="px-6 py-2 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700"
            >
              Seed Investors
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
