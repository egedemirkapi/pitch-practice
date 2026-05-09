'use client'

import { useState, useEffect } from 'react'

interface InvestorProfile {
  id: string
  name: string
  personality_type: string
  voice_id: string
  avatar_url?: string
}

interface InvestorStatus {
  id: string
  status: 'listening' | 'thinking' | 'speaking'
  currentMessage?: string
}

interface InvestorPanelProps {
  investors: InvestorProfile[]
  statuses: InvestorStatus[]
}

export function InvestorPanel({ investors, statuses }: InvestorPanelProps) {
  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-lg font-bold text-gray-200 mb-2">Investors</h2>

      {investors.map(investor => {
        const status = statuses.find(s => s.id === investor.id)
        return (
          <InvestorCard
            key={investor.id}
            investor={investor}
            status={status?.status || 'listening'}
            currentMessage={status?.currentMessage}
          />
        )
      })}
    </div>
  )
}

interface InvestorCardProps {
  investor: InvestorProfile
  status: 'listening' | 'thinking' | 'speaking'
  currentMessage?: string
}

function InvestorCard({ investor, status, currentMessage }: InvestorCardProps) {
  const [isExpanded, setIsExpanded] = useState(false)

  // Auto-expand when speaking
  useEffect(() => {
    if (status === 'speaking' && currentMessage) {
      setIsExpanded(true)
    }
  }, [status, currentMessage])

  return (
    <div
      className={`
        p-4 rounded-lg border-2 transition-all
        ${status === 'speaking' ? 'border-green-500 bg-green-900 bg-opacity-20' : ''}
        ${status === 'thinking' ? 'border-yellow-500 bg-yellow-900 bg-opacity-10' : ''}
        ${status === 'listening' ? 'border-gray-600 bg-gray-800' : ''}
      `}
    >
      <div className="flex items-start gap-3">
        {/* Avatar */}
        <div className="flex-shrink-0">
          <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white font-bold text-lg">
            {investor.name.split(' ').map(n => n[0]).join('')}
          </div>
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between mb-1">
            <h3 className="font-semibold text-white truncate">{investor.name}</h3>
            <StatusIndicator status={status} />
          </div>

          <p className="text-xs text-gray-400 capitalize mb-2">
            {investor.personality_type.replace('-', ' ')} Investor
          </p>

          {/* Current message */}
          {currentMessage && (
            <div className="mt-2 p-2 bg-gray-900 rounded text-sm text-gray-200">
              <p className="line-clamp-3">{currentMessage}</p>
              {currentMessage.length > 100 && (
                <button
                  onClick={() => setIsExpanded(!isExpanded)}
                  className="text-blue-400 text-xs mt-1 hover:underline"
                >
                  {isExpanded ? 'Show less' : 'Show more'}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function StatusIndicator({ status }: { status: 'listening' | 'thinking' | 'speaking' }) {
  if (status === 'speaking') {
    return (
      <div className="flex items-center gap-1 text-green-400 text-xs">
        <div className="flex gap-0.5">
          <div className="w-1 h-3 bg-green-400 animate-pulse" style={{ animationDelay: '0ms' }}></div>
          <div className="w-1 h-4 bg-green-400 animate-pulse" style={{ animationDelay: '150ms' }}></div>
          <div className="w-1 h-3 bg-green-400 animate-pulse" style={{ animationDelay: '300ms' }}></div>
        </div>
        <span className="font-medium">Speaking</span>
      </div>
    )
  }

  if (status === 'thinking') {
    return (
      <div className="flex items-center gap-1 text-yellow-400 text-xs">
        <div className="w-2 h-2 bg-yellow-400 rounded-full animate-pulse"></div>
        <span>Thinking</span>
      </div>
    )
  }

  return (
    <div className="flex items-center gap-1 text-gray-500 text-xs">
      <div className="w-2 h-2 bg-gray-500 rounded-full"></div>
      <span>Listening</span>
    </div>
  )
}
