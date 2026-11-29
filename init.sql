-- Enable UUID generation and trigram search
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- ==========================================
-- PL/pgSQL Triggers & Functions
-- ==========================================

-- 1. Auto-update timestamp function
CREATE OR REPLACE FUNCTION trigger_set_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ==========================================
-- Tables
-- ==========================================

-- 1. Books Table
CREATE TABLE books (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id VARCHAR(255) NOT NULL DEFAULT 'local-user',
    title VARCHAR(255) NOT NULL,
    author VARCHAR(255),
    epub_file_path TEXT NOT NULL,
    cover_image_path TEXT,
    language VARCHAR(10) DEFAULT 'ar', -- 'ar' or 'en'
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER set_timestamp_books
BEFORE UPDATE ON books
FOR EACH ROW EXECUTE FUNCTION trigger_set_timestamp();


-- 2. Book Contents (For Global Search across the library)
CREATE TABLE book_contents (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    book_id UUID NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    chapter_id VARCHAR(255), -- Corresponds to EPUB spine/manifest ID
    text_content TEXT NOT NULL,
    search_vector TSVECTOR, -- For PostgreSQL Full-Text Search
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- PL/pgSQL Function to auto-update the search vector for Arabic/English
CREATE OR REPLACE FUNCTION update_search_vector()
RETURNS TRIGGER AS $$
BEGIN
    -- Uses the built-in 'arabic' dictionary to handle basic stemming and stop words.
    -- For English books, 'english' can be mapped dynamically if needed.
    NEW.search_vector := to_tsvector('arabic', NEW.text_content);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_book_search_vector
BEFORE INSERT OR UPDATE ON book_contents
FOR EACH ROW EXECUTE FUNCTION update_search_vector();

-- Create a GIN index to make Global Search lightning fast
CREATE INDEX idx_book_contents_search ON book_contents USING GIN(search_vector);


-- 3. Reading Progress (Syncing exact location)
CREATE TABLE reading_progress (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    book_id UUID NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    current_cfi TEXT NOT NULL, -- The EPUB.js Canonical Fragment Identifier
    progress_percentage DECIMAL(5,2) DEFAULT 0.00,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(book_id)
);

CREATE TRIGGER set_timestamp_reading_progress
BEFORE UPDATE ON reading_progress
FOR EACH ROW EXECUTE FUNCTION trigger_set_timestamp();


-- 4. Annotations (Highlights & Notes)
CREATE TABLE annotations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    book_id UUID NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    cfi_range TEXT NOT NULL, -- Start and end CFI for the highlight
    highlighted_text TEXT NOT NULL,
    note_content TEXT, -- Nullable, in case they only highlight without adding a note
    color_code VARCHAR(50) DEFAULT 'yellow',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER set_timestamp_annotations
BEFORE UPDATE ON annotations
FOR EACH ROW EXECUTE FUNCTION trigger_set_timestamp();


-- 5. Vocabulary Builder
CREATE TABLE vocabulary_builder (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id VARCHAR(255) NOT NULL DEFAULT 'local-user',
    book_id UUID REFERENCES books(id) ON DELETE SET NULL,
    word VARCHAR(255) NOT NULL,
    context_sentence TEXT, -- The sentence where the word was found
    translation TEXT NOT NULL, -- Fetched from the local StarDict dictionary
    source_language VARCHAR(10),
    target_language VARCHAR(10),
    mastered BOOLEAN DEFAULT FALSE, -- Allows you to hide words you've learned
    source VARCHAR(20) DEFAULT 'auto', -- 'auto' (reading lookup) or 'manual'
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for quick lookups in the vocabulary builder
CREATE INDEX idx_vocab_word ON vocabulary_builder(word);
CREATE INDEX idx_vocab_book ON vocabulary_builder(book_id);
CREATE INDEX idx_vocab_source ON vocabulary_builder(source);

-- 6. Bookmarks (Kindle-style page bookmarks)
CREATE TABLE bookmarks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    book_id UUID NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    cfi TEXT NOT NULL,
    chapter_title VARCHAR(255),
    progress_percentage DECIMAL(5,2) DEFAULT 0.00,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_bookmarks_book ON bookmarks(book_id);
