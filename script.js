
const form = document.getElementById('chat-form');
const input = document.getElementById('user-input');
const chatBox = document.getElementById('chat-box');
const clearBtn = document.getElementById('clear-btn');
const apiKeyInput = document.getElementById('api-key-input');
const saveKeyBtn = document.getElementById('save-key-btn');
const settingsToggle = document.getElementById('settings-toggle');
const settingsPanel = document.getElementById('settings-panel');

// Default API Key (Obfuscated)
const ENCODED_KEY = "c2stb3ItdjEtNjQyNDk3ZjNlNDlmNzk4M2Q0NTUwZDFlZDlmNzMwYzgwYzE2MjNiODlkZTc4MmI0M2RhMmE1Y2RlMDA4MjlhYg==";
const DEFAULT_API_KEY = atob(ENCODED_KEY);

settingsToggle.addEventListener('click', () => {
  if (settingsPanel.classList.contains('hidden')) {
    settingsPanel.classList.remove('hidden');
    settingsPanel.style.display = 'block';
  } else {
    settingsPanel.classList.add('hidden');
    settingsPanel.style.display = 'none';
  }
});

let chatHistory = JSON.parse(localStorage.getItem('chatHistory')) || [];

let savedKey = localStorage.getItem('openRouterApiKey');
if (!savedKey) {
  savedKey = DEFAULT_API_KEY;
  localStorage.setItem('openRouterApiKey', savedKey);
}
apiKeyInput.value = savedKey;

saveKeyBtn.addEventListener('click', () => {
  const key = apiKeyInput.value.trim();
  if (key) {
    localStorage.setItem('openRouterApiKey', key);
    alert("API Key saved!");
  } else {
    alert("Please enter a valid API Key.");
  }
});

function renderHistory() {
  chatBox.innerHTML = '';

  if (chatHistory.length === 0) {
    chatBox.innerHTML = `
        <div class="welcome-message">
            <i class="fa-solid fa-comments"></i>
            <h2>Welcome!</h2>
            <p>Select a model below and start chatting.</p>
        </div>
      `;
    return;
  }

  chatHistory.forEach(msg => {
    appendMessageToDOM(msg.role, msg.content);
  });
  chatBox.scrollTop = chatBox.scrollHeight;
}

renderHistory();

clearBtn.addEventListener('click', () => {
  if (confirm("Are you sure you want to clear the chat history?")) {
    localStorage.removeItem('chatHistory');
    chatHistory = [];
    renderHistory();
  }
});

form.addEventListener('submit', async function (e) {
  e.preventDefault();

  const userMessage = input.value.trim();
  if (!userMessage) return;

  const apiKey = apiKeyInput.value.trim();
  if (!apiKey) {
    alert("Please enter an API Key in the settings above.");
    return;
  }

  localStorage.setItem('openRouterApiKey', apiKey);

  if (chatHistory.length === 0) {
    chatBox.innerHTML = '';
  }

  appendMessageToDOM('user', userMessage);
  saveMessage('user', userMessage);

  input.value = '';

  const botMessageDiv = document.createElement('div');
  botMessageDiv.classList.add('message', 'bot');
  chatBox.appendChild(botMessageDiv);
  chatBox.scrollTop = chatBox.scrollHeight;

  const contentSpan = document.createElement('span');
  botMessageDiv.appendChild(contentSpan);

  const typingIndicator = document.createElement('div');
  typingIndicator.className = 'typing-indicator';
  typingIndicator.innerHTML = `
      <div class="typing-dot"></div>
      <div class="typing-dot"></div>
      <div class="typing-dot"></div>
  `;
  botMessageDiv.appendChild(typingIndicator);

  let fullBotResponse = "";
  let debugLog = []; // Capture debug info

  try {
    const selectedModel = document.getElementById('model-select').value;

    // Strict Indonesian System Prompt
    const instructions = "Kamu adalah asisten AI yang cerdas. Kamu WAJIB menjawab pertanyaan dalam Bahasa Indonesia yang baik, sopan, dan jelas, tidak peduli bahasa apa yang digunakan pengguna.";

    const messagesPayload = [
      {
        "role": "system",
        "content": instructions
      },
      ...chatHistory.slice(-5).map(msg => ({ role: msg.role === 'user' ? 'user' : 'assistant', content: msg.content })),
      {
        "role": "user",
        "content": userMessage
      }
    ];

    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": window.location.href,
        "X-Title": "Local Chatbot"
      },
      body: JSON.stringify({
        "model": selectedModel,
        "messages": messagesPayload,
        "stream": true
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      if (typingIndicator.parentNode) typingIndicator.remove();
      contentSpan.textContent = `Error: ${response.status} - ${errorText}`;
      if (response.status === 401) {
        contentSpan.textContent += "\nPlease check your API Key in the settings above.";
      }
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";
    let isFirstChunk = true;

    const processLine = (line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed === "data: [DONE]") return;

      if (trimmed.startsWith("data: ")) {
        try {
          const jsonStr = trimmed.slice(6);
          const json = JSON.parse(jsonStr);

          if (json.error) {
            throw new Error(json.error.message || "Unknown stream error");
          }

          // Log first chunk for debug
          if (isFirstChunk) {
            debugLog.push("First Chunk: " + JSON.stringify(json));
          }

          const delta = json.choices[0]?.delta || {};
          const content = delta.content || delta.reasoning || "";

          if (content) {
            if (isFirstChunk) {
              if (typingIndicator.parentNode) typingIndicator.remove();
              isFirstChunk = false;
            }

            contentSpan.textContent += content;
            fullBotResponse += content;
            chatBox.scrollTop = chatBox.scrollHeight;
          }
        } catch (e) {
          debugLog.push("Parse Error: " + e.message);
          console.warn("Stream parse warning:", e);
        }
      }
    };

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        buffer += chunk;
        const lines = buffer.split("\n");
        buffer = lines.pop();

        for (const line of lines) {
          processLine(line);
        }
      }
      if (buffer) {
        processLine(buffer);
      }
    } catch (readError) {
      if (typingIndicator.parentNode) typingIndicator.remove();
      console.error("Stream read error:", readError);
      contentSpan.textContent += `\n[Network Error: ${readError.message}]`;
    } finally {
      if (typingIndicator.parentNode) typingIndicator.remove();
    }

    if (fullBotResponse) {
      saveMessage('bot', fullBotResponse);
    } else {
      // Debug output on empty response
      if (!contentSpan.textContent) {
        contentSpan.innerHTML = `
                 <strong>(No response content received)</strong><br>
                 <small style="color:red">Debug Info:</small><br>
                 <pre style="font-size:10px; background:#eee; padding:5px;">${debugLog.join('\n') || "No data received from stream."}</pre>
             `;
      }
    }

  } catch (error) {
    if (typingIndicator.parentNode) typingIndicator.remove();
    contentSpan.textContent = "Error: Failed to communicate with the server.";
    console.error(error);
  }
});

function appendMessageToDOM(sender, text) {
  const msg = document.createElement('div');
  msg.classList.add('message', sender);

  const span = document.createElement('span');
  span.textContent = text;
  msg.appendChild(span);

  chatBox.appendChild(msg);
  chatBox.scrollTop = chatBox.scrollHeight;
  return msg;
}

function saveMessage(role, content) {
  chatHistory.push({ role, content });
  localStorage.setItem('chatHistory', JSON.stringify(chatHistory));
}
