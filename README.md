# LearnMate — KICD Senior School AI Learning & Assessment Platform

LearnMate is a full-stack educational web application built for Kenyan Senior School learners (**Grades 10–12**) under the KICD / KNEC assessment framework[cite: 1, 3, 4]. It combines a React (Vite + Bootstrap) frontend with a FastAPI + SQLite backend, supporting **online AI exam generation** (Gemini and Groq) alongside **local offline AI inference** via `llama-cpp-python` (`Qwen2.5-Math-1.5B-Instruct-Q4_K_M.gguf`)[cite: 1, 6].

---

## Key Features

* **Curriculum-Grounded KNEC / KICD Exam Builder (`ExamPage.jsx` & `exam.py`)**
  * Loads subjects, strands, and sub-strands dynamically from `kicd_data.py` across Grades 10–12[cite: 3, 4].
  * Controlled setup form with **Exam Type** (`CAT` — 30 marks or `FULL EXAM` — 100 marks), **Subject**, **Strand**, and **Sub-strand radio buttons** (no auto-generation on page load).
  * Live percentage progress bar (`0% → 100%`) while generating Section I (multiple-choice) and Section II (structured/calculation/extended) papers.
  * Caches generated papers temporarily in `backend/temp_exams/<exam_id>.json`, grades structured answers, records results to SQLite (`exam_results`), and deletes the temporary JSON file upon submission.
  * Multi-provider fallback order: **Gemini** → **Groq** → **Local `Qwen2.5-Math-1.5B` GGUF**.
* **Arcade Speed Math & Emoji Algebra (`QuickChallenge.jsx`)**
  * Game-engine-inspired CSS + SVG HUD with a circular reactor timer, shield indicators, combo streaks, CRT scanlines, and hit/shake feedback.
  * Includes **Speed Arithmetic Blitz** and **Emoji Algebra Decoder** across **Level 1** (1 unknown), **Level 2** (2 unknowns, 2 equations), and **Level 3** (3 unknowns, 3 equations)[cite: 1].
* **Streaming AI Tutor & Session Persistence (`main.py`)**
  * Streams responses via `/api/chat/stream` using local `llama-cpp-python` (`Qwen2.5-Math-1.5B-Instruct-Q4_K_M.gguf`) with session and message history stored in `learnmate.db`[cite: 6].

---

## Project Structure

```text
learnmate/
├── backend/
│   ├── main.py              # FastAPI entry point, SQLite setup, auth, sessions & streaming chat
│   ├── exam.py              # KICD curriculum endpoints, AI paper generator, grader & submission
│   ├── challenge.py         # Speed challenge endpoints & score saving
│   ├── kicd_data.py         # KICD Senior School curriculum data (Grades 10, 11, 12)
│   ├── learnmate.db         # SQLite database (auto-created on startup)
│   ├── temp_exams/          # Temporary JSON exam files (auto-cleaned on paper submission)
│   ├── models/              # Local GGUF model files (e.g., Qwen2.5-Math-1.5B-Instruct-Q4_K_M.gguf)
│   └── .env                 # Environment variables & API keys (do not commit)
└── frontend/
    └── src/
        ├── components/
        │   └── MathText.jsx
        └── pages/
            ├── ExamPage.jsx
            └── QuickChallenge.jsx


## Backend Setup & Run

1. **Create and activate a Python virtual environment** inside `backend/`:
   ```bash
   cd backend
   python3 -m venv env
   source env/bin/activate