const form = document.getElementById('chat-form');
const input = document.getElementById('user-input');
const chatBox = document.getElementById('chat-box');
const themeToggle = document.getElementById('theme-toggle');
const clearChatButton = document.getElementById('clear-chat');
const regenerateButton = document.getElementById('regenerate-btn');

const STORAGE_KEY = 'ai-chat-history';
const THEME_KEY = 'ai-chat-theme';
const conversation = [];
let lastUserPrompt = '';
let isLoading = false;

initialize();

form.addEventListener('submit', async function (event) {
  event.preventDefault();
  if (isLoading) return;

  const userMessage = input.value.trim();
  if (!userMessage) return;

  lastUserPrompt = userMessage;
  appendMessage('user', userMessage);
  conversation.push({ role: 'user', text: userMessage });
  input.value = '';
  resizeTextarea();

  const thinkingMessage = appendMessage('assistant', 'Sedang berpikir...');
  setLoading(true);

  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ conversation })
    });

    let data = null;
    try {
      data = await response.json();
    } catch (error) {
      data = null;
    }

    if (!response.ok || !data || typeof data.result !== 'string' || !data.result.trim()) {
      throw new Error('No result');
    }

    const aiReply = formatReadableText(data.result.trim());
    conversation.push({ role: 'model', text: aiReply });
    updateAssistantMessage(thinkingMessage, aiReply);
    saveChat();
  } catch (error) {
    updateAssistantMessage(thinkingMessage, error.message === 'No result'
      ? 'Maaf, tidak ada respons yang diterima.'
      : 'Gagal mendapatkan respons dari server.');
  } finally {
    setLoading(false);
    scrollToBottom();
  }
});

input.addEventListener('keydown', function (event) {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    form.requestSubmit();
  }
});

input.addEventListener('input', resizeTextarea);

themeToggle.addEventListener('click', function () {
  document.body.classList.toggle('theme-light');
  const isLight = document.body.classList.contains('theme-light');
  themeToggle.textContent = isLight ? '🌙' : '☀️';
  localStorage.setItem(THEME_KEY, isLight ? 'light' : 'dark');
});

clearChatButton.addEventListener('click', function () {
  if (confirm('Hapus riwayat chat?')) {
    conversation.length = 0;
    lastUserPrompt = '';
    chatBox.innerHTML = '';
    localStorage.removeItem(STORAGE_KEY);
    appendWelcomeMessage();
  }
});

regenerateButton.addEventListener('click', async function () {
  if (!lastUserPrompt || isLoading) return;
  const lastUserMessage = lastUserPrompt;
  const filtered = conversation.filter((item) => item.role !== 'model' || item.text !== '');
  conversation.length = 0;
  filtered.forEach((item) => conversation.push(item));
  const lastUserEntry = conversation.filter((item) => item.role === 'user').pop();
  if (lastUserEntry) {
    conversation.splice(conversation.indexOf(lastUserEntry), 1);
  }
  chatBox.innerHTML = '';
  const restoredMessages = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  if (restoredMessages.length) {
    restoredMessages.forEach((message) => {
      if (message.role === 'user') {
        appendMessage('user', message.text, message.timestamp, false);
      } else if (message.role === 'model') {
        appendMessage('assistant', message.text, message.timestamp, false);
      }
    });
  }
  input.value = lastUserMessage;
  form.requestSubmit();
});

function initialize() {
  const savedTheme = localStorage.getItem(THEME_KEY) || 'dark';
  if (savedTheme === 'light') {
    document.body.classList.add('theme-light');
    themeToggle.textContent = '🌙';
  } else {
    themeToggle.textContent = '☀️';
  }

  const savedMessages = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  if (savedMessages.length) {
    savedMessages.forEach((message) => {
      if (message.role === 'user') {
        appendMessage('user', message.text, message.timestamp, false);
      } else if (message.role === 'model') {
        appendMessage('assistant', message.text, message.timestamp, false);
      }
    });
    conversation.splice(0, conversation.length, ...savedMessages);
    lastUserPrompt = savedMessages.filter((item) => item.role === 'user').pop()?.text || '';
  } else {
    appendWelcomeMessage();
  }

  resizeTextarea();
}

function appendMessage(sender, text, timestamp = null, save = true) {
  const row = document.createElement('div');
  row.className = `message-row ${sender === 'user' ? 'user' : 'assistant'}`;

  const avatar = document.createElement('div');
  avatar.className = 'avatar';
  avatar.textContent = sender === 'user' ? 'U' : 'AI';

  const bubble = document.createElement('div');
  bubble.className = `message-bubble ${sender === 'user' ? 'user' : 'assistant'}`;

  const content = document.createElement('div');
  content.className = 'message-content';
  content.textContent = text;

  const meta = document.createElement('div');
  meta.className = 'message-time';
  meta.textContent = timestamp || formatTime(new Date());

  bubble.appendChild(content);

  if (sender === 'assistant') {
    const actions = document.createElement('div');
    actions.className = 'message-actions';
    const copyBtn = document.createElement('button');
    copyBtn.className = 'action-btn';
    copyBtn.type = 'button';
    copyBtn.textContent = 'Salin';
    copyBtn.addEventListener('click', async function () {
      try {
        await navigator.clipboard.writeText(text);
        copyBtn.textContent = 'Tersalin';
        setTimeout(() => {
          copyBtn.textContent = 'Salin';
        }, 1200);
      } catch (error) {
        copyBtn.textContent = 'Salin';
      }
    });
    actions.appendChild(copyBtn);
    bubble.appendChild(actions);
  }

  bubble.appendChild(meta);

  if (sender === 'assistant') {
    row.appendChild(avatar);
  }
  row.appendChild(bubble);
  if (sender === 'user') {
    row.appendChild(avatar);
  }

  chatBox.appendChild(row);
  scrollToBottom();

  if (save) {
    const entry = {
      role: sender === 'user' ? 'user' : 'model',
      text,
      timestamp: meta.textContent
    };
    conversation.push(entry);
    saveChat();
  }

  return row;
}

function updateAssistantMessage(row, text) {
  const content = row.querySelector('.message-content');
  const meta = row.querySelector('.message-time');
  const actions = row.querySelector('.message-actions');
  if (content) {
    content.textContent = text;
  }
  if (meta) {
    meta.textContent = formatTime(new Date());
  }
  if (actions) {
    actions.style.display = 'flex';
  }
}

function setLoading(loading) {
  isLoading = loading;
  const submitButton = form.querySelector('button[type="submit"]');
  input.disabled = loading;
  submitButton.disabled = loading;
  submitButton.textContent = loading ? '⋯' : '➤';
  if (loading) {
    input.focus();
  }
}

function appendWelcomeMessage() {
  const welcome = document.createElement('div');
  welcome.className = 'message-row assistant';
  welcome.innerHTML = `
    <div class="avatar">AI</div>
    <div class="message-bubble assistant">
      <div class="message-content">Halo! Saya siap membantu. Tanyakan apa saja.</div>
      <div class="message-time">${formatTime(new Date())}</div>
    </div>`;
  chatBox.appendChild(welcome);
}

function formatReadableText(text) {
  return text
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^(#{1,6})\s*/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/^[-*+]\s+/gm, '• ')
    .replace(/^\d+\.\s+/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function formatTime(date) {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function resizeTextarea() {
  input.style.height = 'auto';
  input.style.height = `${Math.min(input.scrollHeight, 180)}px`;
}

function scrollToBottom() {
  chatBox.scrollTop = chatBox.scrollHeight;
}

function saveChat() {
  const history = conversation.filter((item) => item.role === 'user' || item.role === 'model');
  localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
}

