"""
RAG Chatbot Backend with Ollama Integration
Handles document loading, vector embeddings, and RAG-based responses
"""

import os
import json
import pickle
from typing import List, Tuple
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import requests
import numpy as np
from datetime import datetime

# For document loading and processing
from langchain_community.document_loaders import (
    TextLoader,
    PyPDFLoader,
    DirectoryLoader,
)
from langchain.text_splitter import RecursiveCharacterTextSplitter
from langchain_community.embeddings import OllamaEmbeddings
from langchain_community.vectorstores import FAISS
from langchain_community.llms import Ollama
from langchain.chains import RetrievalQA
from langchain.prompts import PromptTemplate

# ========================
# Configuration
# ========================

OLLAMA_BASE_URL = "http://localhost:11434"
EMBEDDING_MODEL = "nomic-embed-text"  # Fast, efficient embedding model
LLM_MODEL = "mistral"  # Or use: "neural-chat", "dolphin-mixtral", "llama2"
DOCUMENTS_DIR = "./documents"
VECTOR_DB_PATH = "./vector_db"
CHUNK_SIZE = 1000
CHUNK_OVERLAP = 200

# ========================
# FastAPI Setup
# ========================

app = FastAPI(title="RAG Chatbot API")

# Enable CORS for frontend communication
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ========================
# Pydantic Models
# ========================

class ChatRequest(BaseModel):
    query: str
    use_context: bool = True

class ChatResponse(BaseModel):
    response: str
    sources: List[str]
    timestamp: str

class DocumentUploadResponse(BaseModel):
    message: str
    documents_processed: int

class StatusResponse(BaseModel):
    ollama_connected: bool
    vector_db_loaded: bool
    documents_count: int
    embedding_model: str
    llm_model: str

# ========================
# Global State
# ========================

vector_db = None
qa_chain = None
documents_metadata = {}

# ========================
# Helper Functions
# ========================

def check_ollama_connection():
    """Verify Ollama server is running"""
    try:
        response = requests.get(f"{OLLAMA_BASE_URL}/api/tags", timeout=5)
        return response.status_code == 200
    except:
        return False

def load_documents(directory: str = DOCUMENTS_DIR) -> List:
    """Load documents from directory"""
    if not os.path.exists(directory):
        os.makedirs(directory)
        print(f"Created documents directory at {directory}")
        return []
    
    documents = []
    
    # Load text files
    txt_loader = DirectoryLoader(
        directory,
        glob="**/*.txt",
        loader_cls=TextLoader,
    )
    documents.extend(txt_loader.load())
    
    # Load PDF files
    try:
        pdf_loader = DirectoryLoader(
            directory,
            glob="**/*.pdf",
            loader_cls=PyPDFLoader,
        )
        documents.extend(pdf_loader.load())
    except Exception as e:
        print(f"Note: PDF loading encountered an issue: {e}")
    
    print(f"Loaded {len(documents)} documents")
    return documents

def chunk_documents(documents: List) -> List:
    """Split documents into chunks"""
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=CHUNK_SIZE,
        chunk_overlap=CHUNK_OVERLAP,
    )
    chunks = splitter.split_documents(documents)
    print(f"Created {len(chunks)} chunks")
    return chunks

def create_vector_db(chunks: List):
    """Create FAISS vector database from document chunks"""
    global vector_db
    
    print("Creating embeddings and vector database...")
    embeddings = OllamaEmbeddings(
        base_url=OLLAMA_BASE_URL,
        model=EMBEDDING_MODEL,
    )
    
    vector_db = FAISS.from_documents(chunks, embeddings)
    vector_db.save_local(VECTOR_DB_PATH)
    print(f"Vector database saved to {VECTOR_DB_PATH}")
    return vector_db

def load_vector_db():
    """Load existing FAISS vector database"""
    global vector_db
    
    if not os.path.exists(VECTOR_DB_PATH) or not os.path.exists(os.path.join(VECTOR_DB_PATH, "index.faiss")):
        print("No vector database found")
        return None
    
    embeddings = OllamaEmbeddings(
        base_url=OLLAMA_BASE_URL,
        model=EMBEDDING_MODEL,
    )
    
    vector_db = FAISS.load_local(VECTOR_DB_PATH, embeddings)
    print("Vector database loaded")
    return vector_db

def setup_qa_chain():
    """Setup RAG chain with Ollama LLM"""
    global qa_chain, vector_db
    
    if vector_db is None:
        return None
    
    llm = Ollama(
        base_url=OLLAMA_BASE_URL,
        model=LLM_MODEL,
        temperature=0.7,
        num_ctx=2048,
        keep_alive="0",  # Unloads model immediately to free VRAM for embedding model conflicts
    )
    
    # Custom prompt template
    prompt_template = """Use the following pieces of context to answer the question. 
If you don't know the answer, just say that you don't know, don't try to make up an answer.

Context:
{context}

Question: {question}

Answer:"""
    
    PROMPT = PromptTemplate(
        template=prompt_template,
        input_variables=["context", "question"]
    )
    
    qa_chain = RetrievalQA.from_chain_type(
        llm=llm,
        chain_type="stuff",
        retriever=vector_db.as_retriever(search_kwargs={"k": 3}),
        chain_type_kwargs={"prompt": PROMPT},
        return_source_documents=True,
    )
    
    print("QA chain setup complete")
    return qa_chain

# ========================
# API Endpoints
# ========================

@app.on_event("startup")
async def startup_event():
    """Initialize RAG system on startup"""
    print("Starting RAG Chatbot...")
    
    if not check_ollama_connection():
        print("⚠️  WARNING: Ollama not running on http://localhost:11434")
        print("Please start Ollama with: ollama serve")
    else:
        print("✓ Ollama connected")
    
    # Load vector database if it exists
    load_vector_db()
    
    # Setup QA chain
    if vector_db is not None:
        setup_qa_chain()

@app.get("/api/status", response_model=StatusResponse)
async def get_status():
    """Get system status"""
    doc_count = len(os.listdir(DOCUMENTS_DIR)) if os.path.exists(DOCUMENTS_DIR) else 0
    
    return StatusResponse(
        ollama_connected=check_ollama_connection(),
        vector_db_loaded=vector_db is not None,
        documents_count=doc_count,
        embedding_model=EMBEDDING_MODEL,
        llm_model=LLM_MODEL,
    )

@app.post("/api/chat", response_model=ChatResponse)
async def chat(request: ChatRequest):
    """Process user query and return RAG-based response"""
    global qa_chain
    
    if qa_chain is None:
        raise HTTPException(
            status_code=400,
            detail="RAG system not initialized. Please upload documents first."
        )
    
    if not request.query.strip():
        raise HTTPException(status_code=400, detail="Query cannot be empty")
    
    try:
        result = qa_chain({"query": request.query})
        
        sources = []
        if "source_documents" in result:
            sources = [
                doc.metadata.get("source", "Unknown")
                for doc in result["source_documents"]
            ]
        
        return ChatResponse(
            response=result["result"],
            sources=list(set(sources)),  # Remove duplicates
            timestamp=datetime.now().isoformat(),
        )
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error processing query: {str(e)}")

@app.post("/api/documents/process", response_model=DocumentUploadResponse)
async def process_documents():
    """Load documents and create vector database"""
    global vector_db, qa_chain
    
    try:
        # Load documents
        documents = load_documents(DOCUMENTS_DIR)
        
        if not documents:
            raise HTTPException(
                status_code=400,
                detail="No documents found. Please add documents to the 'documents' folder."
            )
        
        # Chunk documents
        chunks = chunk_documents(documents)
        
        # Create vector database
        vector_db = create_vector_db(chunks)
        
        # Setup QA chain
        qa_chain = setup_qa_chain()
        
        return DocumentUploadResponse(
            message="Documents processed successfully",
            documents_processed=len(documents),
        )
    
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error processing documents: {str(e)}")

@app.get("/api/documents/list")
async def list_documents():
    """List all documents in the documents folder"""
    if not os.path.exists(DOCUMENTS_DIR):
        return {"documents": []}
    
    documents = []
    for file in os.listdir(DOCUMENTS_DIR):
        file_path = os.path.join(DOCUMENTS_DIR, file)
        if os.path.isfile(file_path):
            documents.append({
                "name": file,
                "size": os.path.getsize(file_path),
                "type": Path(file).suffix,
            })
    
    return {"documents": documents}

@app.post("/api/documents/clear")
async def clear_documents():
    """Clear vector database and documents"""
    global vector_db, qa_chain
    
    vector_db = None
    qa_chain = None
    
    # Clean vector database directory
    if os.path.exists(VECTOR_DB_PATH):
        import shutil
        shutil.rmtree(VECTOR_DB_PATH)
    
    return {"message": "Vector database cleared"}

# ========================
# Main
# ========================

if __name__ == "__main__":
    import uvicorn
    
    print("""
    🤖 RAG Chatbot with Ollama
    
    Configuration:
    - Ollama URL: {OLLAMA_BASE_URL}
    - Embedding Model: {EMBEDDING_MODEL}
    - LLM Model: {LLM_MODEL}
    - Documents Directory: {DOCUMENTS_DIR}
    - Vector DB Path: {VECTOR_DB_PATH}
    
    Starting server on http://0.0.0.0:8000
    API docs: http://localhost:8000/docs
    """.format(
        OLLAMA_BASE_URL=OLLAMA_BASE_URL,
        EMBEDDING_MODEL=EMBEDDING_MODEL,
        LLM_MODEL=LLM_MODEL,
        DOCUMENTS_DIR=DOCUMENTS_DIR,
        VECTOR_DB_PATH=VECTOR_DB_PATH,
    ))
    
    uvicorn.run(app, host="0.0.0.0", port=8000)