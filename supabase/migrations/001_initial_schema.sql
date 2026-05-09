-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Users table (extends Clerk user data)
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    clerk_id TEXT UNIQUE NOT NULL,
    email TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    has_uploaded_deck BOOLEAN DEFAULT FALSE,
    onboarding_completed BOOLEAN DEFAULT FALSE
);

-- Decks table
CREATE TABLE decks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    file_url TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_size INTEGER,
    num_slides INTEGER,

    -- Extracted information
    company_name TEXT,
    company_stage TEXT CHECK (company_stage IN ('idea', 'pre-seed', 'seed', 'series-a', 'series-b+')),
    industry TEXT,
    business_model TEXT,

    -- Traction data
    revenue_arr TEXT,
    users_count TEXT,
    growth_rate TEXT,

    -- Ask
    ask_amount TEXT,
    ask_purpose TEXT,

    -- Founder info
    founder_names TEXT[],
    founder_experience TEXT CHECK (founder_experience IN ('first-time', 'experienced', 'serial')),
    technical_founder BOOLEAN,

    -- Analysis
    analysis_complete BOOLEAN DEFAULT FALSE,
    business_report JSONB,
    user_confirmed BOOLEAN DEFAULT FALSE,
    user_edits JSONB,

    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Deck slides (for slide-by-slide reference)
CREATE TABLE deck_slides (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    deck_id UUID REFERENCES decks(id) ON DELETE CASCADE,
    slide_number INTEGER NOT NULL,
    slide_image_url TEXT,
    extracted_text TEXT,
    slide_title TEXT,
    key_points TEXT[],
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Investor personas
CREATE TABLE investors (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    title TEXT NOT NULL,
    firm TEXT,

    -- Persona characteristics
    personality_type TEXT CHECK (personality_type IN ('aggressive', 'analytical', 'skeptical', 'visionary-but-demanding', 'numbers-and-traction-focused')),
    investment_thesis TEXT,
    expertise_areas TEXT[],
    stage_preference TEXT[],

    -- Voice settings
    deepgram_voice_id TEXT,
    speaking_pace TEXT CHECK (speaking_pace IN ('fast', 'moderate', 'slow')),
    interrupt_tendency INTEGER CHECK (interrupt_tendency >= 1 AND interrupt_tendency <= 10),

    -- Behavioral traits
    challenge_level INTEGER CHECK (challenge_level >= 1 AND challenge_level <= 10),
    follow_up_intensity INTEGER CHECK (follow_up_intensity >= 1 AND follow_up_intensity <= 10),

    -- System prompt components
    base_prompt_addition TEXT,
    example_questions TEXT[],
    catchphrases TEXT[],

    is_default BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- User-customized investors
CREATE TABLE user_investors (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    base_investor_id UUID REFERENCES investors(id),
    custom_name TEXT,
    custom_settings JSONB,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Pitch sessions
CREATE TABLE pitch_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    deck_id UUID REFERENCES decks(id) ON DELETE CASCADE,

    -- Session configuration
    selected_investors UUID[],
    session_type TEXT CHECK (session_type IN ('full-pitch', 'qa-only', 'practice')),

    -- Session state
    status TEXT CHECK (status IN ('active', 'completed', 'abandoned')),
    current_slide INTEGER DEFAULT 1,

    -- Timing
    started_at TIMESTAMP WITH TIME ZONE,
    ended_at TIMESTAMP WITH TIME ZONE,
    duration_seconds INTEGER,

    -- Performance tracking
    founder_speech_time INTEGER,
    investor_speech_time INTEGER,
    num_interruptions INTEGER DEFAULT 0,
    num_questions INTEGER DEFAULT 0,

    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Messages in pitch sessions (conversation history)
CREATE TABLE pitch_messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id UUID REFERENCES pitch_sessions(id) ON DELETE CASCADE,

    -- Message metadata
    speaker_type TEXT NOT NULL CHECK (speaker_type IN ('founder', 'investor')),
    speaker_id UUID,
    speaker_name TEXT,

    -- Content
    message_text TEXT NOT NULL,
    audio_url TEXT,

    -- Context
    current_slide INTEGER,
    is_interruption BOOLEAN DEFAULT FALSE,
    interrupted_at_word INTEGER,

    -- AI metadata
    ai_context_used JSONB,
    ai_model_used TEXT,
    ai_tokens_used INTEGER,

    timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    sequence_number INTEGER
);

-- Pitch feedback and analysis
CREATE TABLE pitch_feedback (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id UUID REFERENCES pitch_sessions(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,

    -- Overall scores (1-10)
    overall_score INTEGER CHECK (overall_score >= 1 AND overall_score <= 10),
    clarity_score INTEGER CHECK (clarity_score >= 1 AND clarity_score <= 10),
    confidence_score INTEGER CHECK (confidence_score >= 1 AND confidence_score <= 10),
    preparedness_score INTEGER CHECK (preparedness_score >= 1 AND preparedness_score <= 10),
    question_handling_score INTEGER CHECK (question_handling_score >= 1 AND question_handling_score <= 10),

    -- Detailed analysis
    strengths TEXT[],
    weaknesses TEXT[],
    missed_opportunities TEXT[],
    red_flags TEXT[],

    -- Question analysis
    questions_asked JSONB,
    unanswered_questions TEXT[],
    weak_answers TEXT[],

    -- Recommendations
    improvement_areas TEXT[],
    specific_advice TEXT[],

    -- Slide-specific feedback
    slide_feedback JSONB,

    -- Generated report
    full_report TEXT,

    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Cost tracking
CREATE TABLE api_usage (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id),
    session_id UUID REFERENCES pitch_sessions(id),

    service TEXT NOT NULL,
    operation TEXT,
    tokens_used INTEGER,
    characters_processed INTEGER,
    estimated_cost NUMERIC(10, 6),

    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX idx_decks_user_id ON decks(user_id);
CREATE INDEX idx_pitch_sessions_user_id ON pitch_sessions(user_id);
CREATE INDEX idx_pitch_messages_session_id ON pitch_messages(session_id);
CREATE INDEX idx_pitch_feedback_session_id ON pitch_feedback(session_id);
CREATE INDEX idx_api_usage_user_id ON api_usage(user_id);
CREATE INDEX idx_deck_slides_deck_id ON deck_slides(deck_id);

-- Create storage buckets (run this in Supabase Storage UI or via API)
-- Buckets needed:
-- 1. 'pitch-decks' - for PDF files
-- 2. 'deck-slides' - for slide images
-- 3. 'audio-recordings' - for pitch session audio
