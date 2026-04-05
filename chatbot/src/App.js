import React, { useState, useEffect, useRef } from 'react';
import { Send, Upload, Trash2, RefreshCw, FileText, AlertCircle, CheckCircle } from 'lucide-react';

const RAGChatbot = () => {
  const [messages, setMessages] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [showDocuments, setShowDocuments] = useState(false);
  const messagesEndRef = useRef(null);

  const API_BASE = 'http://localhost:8000/api';

  // Scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Fetch status on mount
  useEffect(() => {
    fetchStatus();
    fetchDocuments();
    const interval = setInterval(fetchStatus, 5000);
    return () => clearInterval(interval);
  }, []);

  const fetchStatus = async () => {
    try {
      const response = await fetch(`${API_BASE}/status`);
      if (response.ok) {
        const data = await response.json();
        setStatus(data);
      }
    } catch (error) {
      console.error('Error fetching status:', error);
    }
  };

  const fetchDocuments = async () => {
    try {
      const response = await fetch(`${API_BASE}/documents/list`);
      if (response.ok) {
        const data = await response.json();
        setDocuments(data.documents);
      }
    } catch (error) {
      console.error('Error fetching documents:', error);
    }
  };

  const processDocuments = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE}/documents/process`, {
        method: 'POST',
      });
      console.log(response);
      if (response.ok) {
        const data = await response.json();
        addMessage('system', `✓ ${data.message}. Processed ${data.documents_processed} documents.`);
        fetchStatus();
      } else {
        const error = await response.json();
        addMessage('error', `Error: ${error.detail}`);
      }
    } catch (error) {
      addMessage('error', `Error processing documents: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const clearDocuments = async () => {
    if (!window.confirm('Clear all documents and vector database?')) return;

    try {
      const response = await fetch(`${API_BASE}/documents/clear`, {
        method: 'POST',
      });

      if (response.ok) {
        addMessage('system', '✓ Vector database cleared');
        fetchStatus();
        setDocuments([]);
      }
    } catch (error) {
      addMessage('error', `Error clearing documents: ${error.message}`);
    }
  };

  const addMessage = (role, content, sources = []) => {
    setMessages((prev) => [
      ...prev,
      {
        id: Date.now(),
        role,
        content,
        sources,
        timestamp: new Date(),
      },
    ]);
  };

  const sendMessage = async (e) => {
    e.preventDefault();

    if (!query.trim() || loading) return;

    if (!status?.vector_db_loaded) {
      addMessage('error', 'No documents loaded. Please upload and process documents first.');
      return;
    }

    const userMessage = query;
    addMessage('user', userMessage);
    setQuery('');
    setLoading(true);

    try {
      const response = await fetch(`${API_BASE}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: userMessage,
          use_context: true,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        addMessage('assistant', data.response, data.sources);
      } else {
        const error = await response.json();
        addMessage('error', `Error: ${error.detail}`);
      }
    } catch (error) {
      addMessage('error', `Error sending message: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.container}>
      {/* Sidebar */}
      <div style={styles.sidebar}>
        {/* Header */}
        <div style={styles.sidebarHeader}>
          <h1 style={styles.title}>RAG Chatbot</h1>
          <p style={styles.subtitle}>Powered by Ollama</p>
        </div>

        {/* Status */}
        <div style={styles.statusSection}>
          <div style={styles.statusItem}>
            {status?.ollama_connected ? (
              <CheckCircle size={16} color="#22c55e" />
            ) : (
              <AlertCircle size={16} color="#ef4444" />
            )}
            <span style={styles.statusText}>
              Ollama: {status?.ollama_connected ? 'Connected' : 'Disconnected'}
            </span>
          </div>

          <div style={styles.statusItem}>
            {status?.vector_db_loaded ? (
              <CheckCircle size={16} color="#22c55e" />
            ) : (
              <AlertCircle size={16} color="#eab308" />
            )}
            <span style={styles.statusText}>
              DB: {status?.vector_db_loaded ? 'Ready' : 'Not loaded'}
            </span>
          </div>

          <div style={styles.modelInfo}>
            <p style={styles.infoText}>LLM: {status?.llm_model}</p>
            <p style={styles.infoText}>Embeddings: {status?.embedding_model}</p>
          </div>
        </div>

        {/* Documents Section */}
        <div style={styles.documentsSection}>
          <button
            onClick={() => setShowDocuments(!showDocuments)}
            style={styles.documentButton}
          >
            <FileText size={16} />
            Documents ({documents.length})
          </button>

          {showDocuments && (
            <div style={styles.documentList}>
              {documents.length === 0 ? (
                <p style={styles.noDocuments}>No documents uploaded</p>
              ) : (
                documents.map((doc) => (
                  <div key={doc.name} style={styles.documentItem}>
                    {doc.name}
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Actions */}
        <div style={styles.actionsSection}>
          <button
            onClick={processDocuments}
            disabled={loading}
            style={{
              ...styles.actionButton,
              ...styles.primaryButton,
              opacity: loading || documents.length === 0 ? 0.5 : 1,
              cursor: loading || documents.length === 0 ? 'not-allowed' : 'pointer',
            }}
          >
            {loading ? (
              <>
                <RefreshCw size={16} style={styles.spinningIcon} />
                Processing...
              </>
            ) : (
              <>
                <Upload size={16} />
                Process Documents
              </>
            )}
          </button>

          <button
            onClick={clearDocuments}
            disabled={loading || documents.length === 0}
            style={{
              ...styles.actionButton,
              ...styles.secondaryButton,
              opacity: loading || documents.length === 0 ? 0.5 : 1,
              cursor: loading || documents.length === 0 ? 'not-allowed' : 'pointer',
            }}
          >
            <Trash2 size={16} />
            Clear DB
          </button>
        </div>
      </div>

      {/* Main Chat Area */}
      <div style={styles.mainArea}>
        {/* Messages */}
        <div style={styles.messagesContainer}>
          {messages.length === 0 ? (
            <div style={styles.emptyState}>
              <div style={styles.emoji}>🤖</div>
              <h2 style={styles.emptyTitle}>RAG Chatbot</h2>
              <p style={styles.emptyText}>Upload documents and start asking questions</p>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                style={{
                  ...styles.messageRow,
                  justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start',
                }}
              >
                <div
                  style={{
                    ...styles.messageBubble,
                    ...getMessageStyle(msg.role),
                  }}
                >
                  <p style={styles.messageText}>{msg.content}</p>
                  {msg.sources && msg.sources.length > 0 && (
                    <div style={styles.sourcesSection}>
                      <strong style={styles.sourcesTitle}>Sources:</strong>
                      <div style={styles.sourcesList}>
                        {msg.sources.map((source, idx) => (
                          <div key={idx} style={styles.sourceItem}>
                            • {source}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        <div style={styles.inputArea}>
          <form onSubmit={sendMessage} style={styles.inputForm}>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                status?.vector_db_loaded
                  ? 'Ask a question about your documents...'
                  : 'Upload documents first...'
              }
              disabled={loading || !status?.vector_db_loaded}
              style={{
                ...styles.inputField,
                opacity: loading || !status?.vector_db_loaded ? 0.6 : 1,
              }}
            />
            <button
              type="submit"
              disabled={loading || !query.trim() || !status?.vector_db_loaded}
              style={{
                ...styles.sendButton,
                opacity: loading || !query.trim() || !status?.vector_db_loaded ? 0.5 : 1,
                cursor: loading || !query.trim() || !status?.vector_db_loaded ? 'not-allowed' : 'pointer',
              }}
            >
              {loading ? <RefreshCw size={18} style={styles.spinningIcon} /> : <Send size={18} />}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
const getMessageStyle = (role) => {
  switch (role) {
    case 'user':
      return {
        backgroundColor: '#2563eb',
        color: 'white',
        borderBottomRightRadius: '0',
      };
    case 'error':
      return {
        backgroundColor: 'rgba(127, 29, 29, 0.3)',
        color: '#fca5a5',
        border: '1px solid #991b1b',
        borderBottomLeftRadius: '0',
      };
    case 'system':
      return {
        backgroundColor: 'rgba(20, 83, 45, 0.3)',
        color: '#86efac',
        border: '1px solid #166534',
        borderBottomLeftRadius: '0',
      };
    default:
      return {
        backgroundColor: '#334155',
        color: '#f1f5f9',
        borderBottomLeftRadius: '0',
      };
  }
};

// Styling
const styles = {
  container: {
    display: 'flex',
    height: '100vh',
    backgroundColor: '#0f172a',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    color: '#e2e8f0',
  },
  sidebar: {
    width: '320px',
    borderRight: '1px solid #1e293b',
    display: 'flex',
    flexDirection: 'column',
    backgroundColor: '#0f172a',
    boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.3)',
  },
  sidebarHeader: {
    padding: '24px',
    borderBottom: '1px solid #1e293b',
  },
  title: {
    margin: 0,
    fontSize: '20px',
    fontWeight: 'bold',
    background: 'linear-gradient(to right, #60a5fa, #22d3ee)',
    WebkitBackgroundClip: 'text',
    WebkitTextFillColor: 'transparent',
    backgroundClip: 'text',
  },
  subtitle: {
    margin: '4px 0 0 0',
    fontSize: '12px',
    color: '#94a3b8',
  },
  statusSection: {
    padding: '16px',
    borderBottom: '1px solid #1e293b',
  },
  statusItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    marginBottom: '8px',
    fontSize: '12px',
  },
  statusText: {
    color: '#cbd5e1',
  },
  modelInfo: {
    marginTop: '8px',
    paddingTop: '8px',
    borderTop: '1px solid #1e293b',
  },
  infoText: {
    margin: '4px 0',
    fontSize: '11px',
    color: '#64748b',
  },
  documentsSection: {
    flex: 1,
    overflowY: 'auto',
    padding: '16px',
    borderBottom: '1px solid #1e293b',
  },
  documentButton: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    width: '100%',
    padding: '8px',
    borderRadius: '6px',
    border: 'none',
    backgroundColor: 'transparent',
    color: '#cbd5e1',
    cursor: 'pointer',
    fontSize: '12px',
    fontWeight: '600',
    transition: 'background-color 0.2s',
  },
  documentList: {
    marginTop: '12px',
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },
  documentItem: {
    fontSize: '11px',
    color: '#94a3b8',
    padding: '8px',
    backgroundColor: '#1e293b',
    borderRadius: '4px',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  noDocuments: {
    fontSize: '11px',
    color: '#64748b',
    margin: 0,
  },
  actionsSection: {
    padding: '16px',
    borderTop: '1px solid #1e293b',
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },
  actionButton: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    padding: '10px 16px',
    borderRadius: '8px',
    border: 'none',
    fontWeight: '500',
    fontSize: '13px',
    transition: 'all 0.2s',
  },
  primaryButton: {
    background: 'linear-gradient(to right, #2563eb, #1d4ed8)',
    color: 'white',
  },
  secondaryButton: {
    backgroundColor: '#1e293b',
    color: '#cbd5e1',
  },
  spinningIcon: {
    animation: 'spin 1s linear infinite',
    display: 'inline-block',
  },
  mainArea: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
  },
  messagesContainer: {
    flex: 1,
    overflowY: 'auto',
    padding: '24px',
    display: 'flex',
    flexDirection: 'column',
    gap: '16px',
  },
  emptyState: {
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: {
    fontSize: '48px',
    marginBottom: '16px',
  },
  emptyTitle: {
    fontSize: '20px',
    fontWeight: 'bold',
    color: '#e2e8f0',
    margin: '0 0 8px 0',
  },
  emptyText: {
    fontSize: '14px',
    color: '#94a3b8',
    margin: 0,
  },
  messageRow: {
    display: 'flex',
    justifyContent: 'flex-start',
  },
  messageBubble: {
    maxWidth: '60%',
    padding: '12px 16px',
    borderRadius: '8px',
    fontSize: '13px',
    lineHeight: '1.5',
  },
  messageText: {
    margin: 0,
  },
  sourcesSection: {
    marginTop: '12px',
    paddingTop: '12px',
    borderTop: '1px solid rgba(148, 163, 184, 0.3)',
    fontSize: '11px',
  },
  sourcesTitle: {
    display: 'block',
    marginBottom: '6px',
  },
  sourcesList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  },
  sourceItem: {
    color: '#cbd5e1',
  },
  inputArea: {
    borderTop: '1px solid #1e293b',
    padding: '16px',
    backgroundColor: '#0f172a',
  },
  inputForm: {
    display: 'flex',
    gap: '12px',
  },
  inputField: {
    flex: 1,
    padding: '10px 16px',
    backgroundColor: '#1e293b',
    border: '1px solid #334155',
    borderRadius: '8px',
    color: 'white',
    fontSize: '13px',
    outline: 'none',
    transition: 'border-color 0.2s',
  },
  sendButton: {
    padding: '10px 16px',
    backgroundColor: 'linear-gradient(to right, #2563eb, #1d4ed8)',
    border: 'none',
    borderRadius: '8px',
    color: 'white',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontWeight: '500',
    transition: 'all 0.2s',
    background: 'linear-gradient(to right, #2563eb, #1d4ed8)',
  },
};

// Add keyframe animation
const styleSheet = document.createElement('style');
styleSheet.textContent = `
  @keyframes spin {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
  }
`;
document.head.appendChild(styleSheet);

export default RAGChatbot;