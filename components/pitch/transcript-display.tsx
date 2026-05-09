'use client'

import { useEffect, useRef } from 'react'

interface Message {
  role: 'user' | 'investor'
  investorName?: string
  content: string
  timestamp: number
}

interface TranscriptDisplayProps {
  transcript: string
  conversationHistory: Message[]
}

export function TranscriptDisplay({ transcript, conversationHistory }: TranscriptDisplayProps) {
  const scrollRef = useRef<HTMLDivElement>(null)

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [conversationHistory, transcript])

  return (
    <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-gray-200">Live Transcript</h3>
        <span className="text-xs text-gray-500">{conversationHistory.length} messages</span>
      </div>

      <div
        ref={scrollRef}
        className="h-48 overflow-y-auto space-y-3 text-sm"
      >
        {/* Conversation history */}
        {conversationHistory.map((message, index) => (
          <div key={index} className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <span
                className={`
                  text-xs font-medium
                  ${message.role === 'user' ? 'text-blue-400' : 'text-green-400'}
                `}
              >
                {message.role === 'user' ? 'You' : message.investorName}
              </span>
              <span className="text-xs text-gray-500">
                {new Date(message.timestamp).toLocaleTimeString()}
              </span>
            </div>
            <p className="text-gray-200 pl-2 border-l-2 border-gray-700">
              {message.content}
            </p>
          </div>
        ))}

        {/* Current live transcript */}
        {transcript && (
          <div className="flex flex-col gap-1 opacity-70">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-blue-400">You</span>
              <span className="text-xs text-gray-500 italic">speaking...</span>
            </div>
            <p className="text-gray-300 pl-2 border-l-2 border-blue-500 italic">
              {transcript}
            </p>
          </div>
        )}

        {conversationHistory.length === 0 && !transcript && (
          <div className="flex items-center justify-center h-full text-gray-500 text-sm">
            Conversation will appear here...
          </div>
        )}
      </div>
    </div>
  )
}
