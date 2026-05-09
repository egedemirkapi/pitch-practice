-- Add fields for multi-investor pitch meeting simulator
-- Migration: 004_pitch_meeting_enhancements.sql

-- Add meeting phase tracking
ALTER TABLE pitch_sessions
ADD COLUMN IF NOT EXISTS meeting_phase TEXT
CHECK (meeting_phase IN ('pre_meeting', 'pitch', 'deliberation', 'verdict', 'ended'))
DEFAULT 'pre_meeting';

-- Add difficulty level
ALTER TABLE pitch_sessions
ADD COLUMN IF NOT EXISTS difficulty_level TEXT
CHECK (difficulty_level IN ('easy', 'medium', 'hard', 'brutal'))
DEFAULT 'medium';

-- Add duration field to pitch_messages for audio playback
ALTER TABLE pitch_messages
ADD COLUMN IF NOT EXISTS duration INTEGER DEFAULT 10;

-- Create pitch-audio storage bucket for investor voice recordings
INSERT INTO storage.buckets (id, name, public)
VALUES ('pitch-audio', 'pitch-audio', true)
ON CONFLICT (id) DO NOTHING;

-- Set up storage policies for pitch-audio bucket
CREATE POLICY "Users can upload their own pitch audio"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'pitch-audio' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Anyone can view pitch audio"
ON storage.objects FOR SELECT
USING (bucket_id = 'pitch-audio');

CREATE POLICY "Users can delete their own pitch audio"
ON storage.objects FOR DELETE
USING (bucket_id = 'pitch-audio' AND auth.uid()::text = (storage.foldername(name))[1]);

-- Add indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_pitch_sessions_meeting_phase
ON pitch_sessions(meeting_phase);

CREATE INDEX IF NOT EXISTS idx_pitch_sessions_difficulty
ON pitch_sessions(difficulty_level);

CREATE INDEX IF NOT EXISTS idx_pitch_messages_session_timestamp
ON pitch_messages(pitch_session_id, timestamp);

-- Add comments for documentation
COMMENT ON COLUMN pitch_sessions.meeting_phase IS 'Current phase of the pitch meeting: pre_meeting, pitch, deliberation, verdict, or ended';
COMMENT ON COLUMN pitch_sessions.difficulty_level IS 'Difficulty setting: easy (polite), medium (realistic), hard (aggressive), brutal (shark tank)';
COMMENT ON COLUMN pitch_messages.duration IS 'Duration of audio message in seconds (for TTS playback)';
