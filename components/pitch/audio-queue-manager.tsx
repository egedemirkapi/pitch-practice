'use client'

import { forwardRef, useImperativeHandle, useState, useRef, useEffect } from 'react'

interface AudioItem {
  url: string
  duration: number
  onStart?: () => void
  onEnd?: () => void
}

export interface AudioQueueManagerHandle {
  enqueue: (item: AudioItem) => void
  clear: () => void
  pause: () => void
  resume: () => void
}

/**
 * AudioQueueManager - Manages sequential playback of investor audio
 *
 * Features:
 * - Sequential playback (one at a time)
 * - Automatic queue processing
 * - Callbacks for start/end events
 * - Pause/resume support
 */
export const AudioQueueManager = forwardRef<AudioQueueManagerHandle>((props, ref) => {
  const [queue, setQueue] = useState<AudioItem[]>([])
  const [isPlaying, setIsPlaying] = useState(false)
  const [isPaused, setIsPaused] = useState(false)
  const [currentItem, setCurrentItem] = useState<AudioItem | null>(null)

  const audioRef = useRef<HTMLAudioElement>(null)

  // Expose methods to parent
  useImperativeHandle(ref, () => ({
    enqueue: (item: AudioItem) => {
      console.log('[AudioQueue] Enqueueing audio:', item.url)
      setQueue(prev => [...prev, item])
    },
    clear: () => {
      console.log('[AudioQueue] Clearing queue')
      setQueue([])
      setCurrentItem(null)
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current.src = ''
      }
      setIsPlaying(false)
    },
    pause: () => {
      console.log('[AudioQueue] Pausing')
      setIsPaused(true)
      if (audioRef.current) {
        audioRef.current.pause()
      }
    },
    resume: () => {
      console.log('[AudioQueue] Resuming')
      setIsPaused(false)
      if (audioRef.current && currentItem) {
        audioRef.current.play()
      }
    }
  }))

  // Process queue when items are added
  useEffect(() => {
    if (queue.length > 0 && !isPlaying && !isPaused) {
      playNext()
    }
  }, [queue, isPlaying, isPaused])

  // Play next item in queue
  async function playNext() {
    if (queue.length === 0) {
      setIsPlaying(false)
      setCurrentItem(null)
      return
    }

    const item = queue[0]
    setCurrentItem(item)
    setIsPlaying(true)

    console.log('[AudioQueue] Playing audio:', item.url)

    // Call onStart callback
    if (item.onStart) {
      item.onStart()
    }

    // Load and play audio
    if (audioRef.current) {
      audioRef.current.src = item.url

      try {
        await audioRef.current.play()
      } catch (error) {
        console.error('[AudioQueue] Play error:', error)
        handleAudioEnd()
      }
    }
  }

  // Handle audio end
  function handleAudioEnd() {
    console.log('[AudioQueue] Audio ended')

    // Call onEnd callback
    if (currentItem?.onEnd) {
      currentItem.onEnd()
    }

    // Remove from queue
    setQueue(prev => prev.slice(1))
    setCurrentItem(null)
    setIsPlaying(false)

    // Small delay before playing next
    setTimeout(() => {
      if (queue.length > 1) {
        playNext()
      }
    }, 500)
  }

  // Handle audio error
  function handleAudioError(error: any) {
    console.error('[AudioQueue] Audio error:', error)
    handleAudioEnd()
  }

  return (
    <div className="hidden">
      <audio
        ref={audioRef}
        onEnded={handleAudioEnd}
        onError={handleAudioError}
        preload="auto"
      />

      {/* Debug info (hidden in production) */}
      {process.env.NODE_ENV === 'development' && (
        <div className="fixed bottom-4 left-4 bg-black bg-opacity-75 text-white text-xs p-2 rounded">
          <div>Queue: {queue.length} items</div>
          <div>Playing: {isPlaying ? 'Yes' : 'No'}</div>
          <div>Paused: {isPaused ? 'Yes' : 'No'}</div>
          {currentItem && <div>Current: {currentItem.url.substring(0, 30)}...</div>}
        </div>
      )}
    </div>
  )
})

AudioQueueManager.displayName = 'AudioQueueManager'
