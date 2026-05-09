'use client'

import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useAuth } from '@clerk/nextjs'

interface InvestorProfile {
  id: string
  name: string
  title: string
  personality_type: string
  expertise_areas: string[]
  interrupt_tendency: number
  challenge_level: number
  voice_id: string
}

type Difficulty = 'easy' | 'medium' | 'hard' | 'brutal'

const DIFFICULTY_PRESETS = {
  easy: {
    name: 'Easy',
    description: 'Polite investors, fewer interruptions, more time to think',
    color: 'green',
    interruptionMultiplier: 0.5,
    silenceThreshold: 10
  },
  medium: {
    name: 'Medium',
    description: 'Realistic investor meeting, moderate pressure',
    color: 'blue',
    interruptionMultiplier: 1.0,
    silenceThreshold: 6
  },
  hard: {
    name: 'Hard',
    description: 'Aggressive VCs, frequent interruptions, high pressure',
    color: 'orange',
    interruptionMultiplier: 1.5,
    silenceThreshold: 4
  },
  brutal: {
    name: 'Brutal',
    description: 'Shark tank mode - ruthless questioning, constant pressure',
    color: 'red',
    interruptionMultiplier: 2.0,
    silenceThreshold: 3
  }
}

export default function PitchMeetingSetupPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { userId } = useAuth()
  const deckId = searchParams.get('deckId')

  const [difficulty, setDifficulty] = useState<Difficulty>('medium')
  const [selectedInvestors, setSelectedInvestors] = useState<string[]>([])
  const [availableInvestors, setAvailableInvestors] = useState<InvestorProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    loadInvestors()
  }, [])

  async function loadInvestors() {
    try {
      const response = await fetch('/api/investors')
      if (!response.ok) throw new Error('Failed to load investors')

      const data = await response.json()
      setAvailableInvestors(data.investors)

      // Auto-select first 4 investors
      if (data.investors.length >= 4) {
        setSelectedInvestors(data.investors.slice(0, 4).map((inv: InvestorProfile) => inv.id))
      }

      setLoading(false)
    } catch (error: any) {
      console.error('Failed to load investors:', error)
      setError('Failed to load investors')
      setLoading(false)
    }
  }

  function toggleInvestor(investorId: string) {
    if (selectedInvestors.includes(investorId)) {
      setSelectedInvestors(prev => prev.filter(id => id !== investorId))
    } else {
      if (selectedInvestors.length >= 4) {
        setError('Maximum 4 investors allowed')
        return
      }
      setSelectedInvestors(prev => [...prev, investorId])
    }
  }

  async function createSession() {
    if (!deckId) {
      setError('No deck selected')
      return
    }

    if (selectedInvestors.length < 3) {
      setError('Please select at least 3 investors')
      return
    }

    setCreating(true)
    setError(null)

    try {
      const response = await fetch('/api/pitch/create-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deckId,
          difficulty,
          investorIds: selectedInvestors
        })
      })

      if (!response.ok) throw new Error('Failed to create session')

      const data = await response.json()
      router.push(`/pitch-meeting/${data.sessionId}`)

    } catch (error: any) {
      console.error('Failed to create session:', error)
      setError('Failed to create meeting session')
      setCreating(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-900">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white p-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-2">Configure Your Pitch Meeting</h1>
          <p className="text-gray-400">
            Choose your difficulty level and select which investors will grill you
          </p>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-900 bg-opacity-30 border border-red-500 rounded-lg text-red-200">
            {error}
          </div>
        )}

        {/* Difficulty Selection */}
        <div className="mb-8">
          <h2 className="text-xl font-bold mb-4">Difficulty Level</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {(Object.keys(DIFFICULTY_PRESETS) as Difficulty[]).map(level => {
              const preset = DIFFICULTY_PRESETS[level]
              return (
                <button
                  key={level}
                  onClick={() => setDifficulty(level)}
                  className={`
                    p-4 rounded-lg border-2 text-left transition-all
                    ${difficulty === level
                      ? `border-${preset.color}-500 bg-${preset.color}-900 bg-opacity-30`
                      : 'border-gray-700 bg-gray-800 hover:border-gray-600'
                    }
                  `}
                >
                  <h3 className="font-bold text-lg mb-2">{preset.name}</h3>
                  <p className="text-sm text-gray-400 mb-3">{preset.description}</p>
                  <div className="text-xs text-gray-500 space-y-1">
                    <div>Interruptions: {preset.interruptionMultiplier}x</div>
                    <div>Silence threshold: {preset.silenceThreshold}s</div>
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        {/* Investor Selection */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold">Select Investors</h2>
            <span className="text-sm text-gray-400">
              {selectedInvestors.length} / 4 selected (min: 3)
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {availableInvestors.map(investor => {
              const isSelected = selectedInvestors.includes(investor.id)
              return (
                <button
                  key={investor.id}
                  onClick={() => toggleInvestor(investor.id)}
                  className={`
                    p-4 rounded-lg border-2 text-left transition-all
                    ${isSelected
                      ? 'border-blue-500 bg-blue-900 bg-opacity-30'
                      : 'border-gray-700 bg-gray-800 hover:border-gray-600'
                    }
                  `}
                >
                  <div className="flex items-start gap-3">
                    <div className="flex-shrink-0">
                      <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white font-bold text-lg">
                        {investor.name.split(' ').map(n => n[0]).join('')}
                      </div>
                    </div>

                    <div className="flex-1">
                      <h3 className="font-bold mb-1">{investor.name}</h3>
                      <p className="text-sm text-gray-400 mb-2">{investor.title}</p>
                      <div className="flex flex-wrap gap-1 mb-2">
                        {investor.expertise_areas.slice(0, 3).map((area, idx) => (
                          <span
                            key={idx}
                            className="text-xs px-2 py-0.5 bg-gray-700 rounded"
                          >
                            {area}
                          </span>
                        ))}
                      </div>
                      <div className="flex items-center gap-4 text-xs text-gray-500">
                        <div>Interrupt: {investor.interrupt_tendency}/10</div>
                        <div>Challenge: {investor.challenge_level}/10</div>
                      </div>
                    </div>

                    {isSelected && (
                      <div className="flex-shrink-0">
                        <div className="w-6 h-6 bg-blue-500 rounded-full flex items-center justify-center">
                          <svg className="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                          </svg>
                        </div>
                      </div>
                    )}
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => router.back()}
            className="px-6 py-3 bg-gray-700 text-white rounded-lg hover:bg-gray-600"
          >
            Cancel
          </button>

          <button
            onClick={createSession}
            disabled={creating || selectedInvestors.length < 3}
            className="px-8 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {creating ? 'Creating...' : 'Start Meeting'}
          </button>
        </div>
      </div>
    </div>
  )
}
