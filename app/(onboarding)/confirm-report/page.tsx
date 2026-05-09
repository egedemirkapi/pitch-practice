'use client'

import { useState, useEffect, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useUser } from '@clerk/nextjs'

function ConfirmReportContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const deckId = searchParams.get('deckId')
  const { user } = useUser()

  const [report, setReport] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)

  useEffect(() => {
    if (deckId) {
      fetchReport()
    }
  }, [deckId])

  const fetchReport = async () => {
    try {
      const response = await fetch(`/api/deck/${deckId}`)
      if (!response.ok) {
        console.error('API error:', response.status)
        setLoading(false)
        return
      }
      const data = await response.json()
      setReport(data.business_report || data)
      setLoading(false)
    } catch (error) {
      console.error('Failed to fetch report:', error)
      setLoading(false)
    }
  }

  const handleConfirm = async () => {
    try {
      await fetch(`/api/deck/${deckId}/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmed: true }),
      })

      router.push('/dashboard')
    } catch (error) {
      console.error('Failed to confirm report:', error)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-16 w-16 border-4 border-blue-600 border-t-transparent mb-4"></div>
          <p className="text-xl font-semibold text-gray-700">Loading your report...</p>
        </div>
      </div>
    )
  }

  if (!report) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center">
        <div className="text-center">
          <p className="text-xl text-red-600">Report not found</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 py-12 px-6">
      <div className="max-w-4xl mx-auto">
        <div className="bg-white rounded-2xl shadow-2xl p-8 mb-6">
          <h1 className="text-3xl font-bold mb-2">Your Business Analysis</h1>
          <p className="text-gray-600 mb-6">
            Please review the information we extracted from your deck. You can edit any field if needed.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Company Name */}
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Company Name
              </label>
              <input
                type="text"
                value={report.company_name}
                disabled={!editing}
                className="w-full px-4 py-2 border rounded-lg bg-gray-50"
              />
            </div>

            {/* Tagline */}
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Tagline
              </label>
              <input
                type="text"
                value={report.tagline}
                disabled={!editing}
                className="w-full px-4 py-2 border rounded-lg bg-gray-50"
              />
            </div>

            {/* Company Stage */}
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Company Stage
              </label>
              <input
                type="text"
                value={report.company_stage}
                disabled={!editing}
                className="w-full px-4 py-2 border rounded-lg bg-gray-50"
              />
            </div>

            {/* Industry */}
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Industry
              </label>
              <input
                type="text"
                value={report.industry}
                disabled={!editing}
                className="w-full px-4 py-2 border rounded-lg bg-gray-50"
              />
            </div>

            {/* Ask Amount */}
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Fundraising Ask
              </label>
              <input
                type="text"
                value={report.ask_amount}
                disabled={!editing}
                className="w-full px-4 py-2 border rounded-lg bg-gray-50"
              />
            </div>

            {/* Revenue/ARR */}
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Revenue/ARR
              </label>
              <input
                type="text"
                value={report.revenue_arr}
                disabled={!editing}
                className="w-full px-4 py-2 border rounded-lg bg-gray-50"
              />
            </div>
          </div>

          {/* Problem Statement */}
          <div className="mt-6">
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Problem Statement
            </label>
            <textarea
              value={report.problem_statement}
              disabled={!editing}
              rows={3}
              className="w-full px-4 py-2 border rounded-lg bg-gray-50"
            />
          </div>

          {/* Solution */}
          <div className="mt-6">
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Solution
            </label>
            <textarea
              value={report.solution}
              disabled={!editing}
              rows={3}
              className="w-full px-4 py-2 border rounded-lg bg-gray-50"
            />
          </div>

          {/* Founders */}
          <div className="mt-6">
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Founders
            </label>
            <input
              type="text"
              value={report.founder_names?.join(', ') || ''}
              disabled={!editing}
              className="w-full px-4 py-2 border rounded-lg bg-gray-50"
            />
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex gap-4">
          {!editing ? (
            <>
              <button
                onClick={() => setEditing(true)}
                className="flex-1 bg-gray-600 text-white py-4 px-6 rounded-lg font-semibold text-lg hover:bg-gray-700 transition-colors"
              >
                Edit Information
              </button>
              <button
                onClick={handleConfirm}
                className="flex-1 bg-blue-600 text-white py-4 px-6 rounded-lg font-semibold text-lg hover:bg-blue-700 transition-colors"
              >
                Looks Good! Continue →
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => setEditing(false)}
                className="flex-1 bg-gray-600 text-white py-4 px-6 rounded-lg font-semibold text-lg hover:bg-gray-700 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  // Save edits here
                  setEditing(false)
                }}
                className="flex-1 bg-green-600 text-white py-4 px-6 rounded-lg font-semibold text-lg hover:bg-green-700 transition-colors"
              >
                Save Changes
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default function ConfirmReportPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-16 w-16 border-4 border-blue-600 border-t-transparent mb-4"></div>
          <p className="text-xl font-semibold text-gray-700">Loading...</p>
        </div>
      </div>
    }>
      <ConfirmReportContent />
    </Suspense>
  )
}
