# RAG Chatbot Project

This is a Full-Stack Retrieval-Augmented Generation (RAG) chatbot using FastAPI, Ollama, LangChain, FAISS, and React. It takes custom documents (PDFs, TXT) and creates a vector database to allow users to contextually query their own data.

## Prerequisites

1. [Ollama](https://ollama.ai) installed.
2. Models pulled in Ollama:
   - `ollama pull mistral` (LLM model)
   - `ollama pull nomic-embed-text` (Embedding model)
3. Python 3.9+
4. Node.js v18+

## Project Structure

- `rag_chatbot_backend.py`: FastAPI server handling RAG, embeddings, and LangChain integration.
- `chatbot/`: React-based frontend web application.
- `documents/`: Folder to drop your PDFs or Text files to be embedded.
- `vector_db/`: Automatically generated FAISS vector database.

## 🚀 Setup Instructions

### 1. Backend Setup

1. Open a terminal and navigate to the root directory.
2. Optional but recommended: Create and activate a Virtual Environment.
   ```bash
   python -m venv venv
   # Windows
   venv\Scripts\activate
   # Mac/Linux
   source venv/bin/activate
   ```
3. Install dependencies:
   ```bash
   pip install -r rag_requirements.txt
   ```
4. Start the backend server:
   ```bash
   python rag_chatbot_backend.py
   ```
   *The backend will run on `http://127.0.0.1:8000`.*

### 2. Frontend Setup

1. Open a new terminal and navigate to the `chatbot` directory:
   ```bash
   cd chatbot
   ```
2. Install Node dependencies:
   ```bash
   npm install
   ```
3. Start the React development server:
   ```bash
   npm start
   ```
   *The frontend will be available at `http://localhost:3000`.*

## Setting up GitHub

This repository contains a pre-configured `.gitignore` to avoid uploading unnecessary artifacts (local databases, virtual environments, node modules, and raw documents). You can safely initialize and push this to a remote repository.
