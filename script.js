
const form = document.getElementById('chat-form');
const input = document.getElementById('user-input');
const chatBox = document.getElementById('chat-box');

const API_KEY = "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"; // WARNING: Exposing API key in client-side code is not secure for production.

form.addEventListener('submit', async function (e) {
  e.preventDefault();

  const userMessage = input.value.trim();
  if (!userMessage) return;

  // Append user message
  appendMessage('user', userMessage);
  input.value = '';

  // Create bot message container immediately
  const botMessageDiv = appendMessage('bot', '');

  try {
    console.log("Starting fetch request...");
    const selectedModel = document.getElementById('model-select').value;
    console.log("Using model:", selectedModel);

    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        "model": selectedModel,
        "messages": [
          {
            "role": "system",
            "content": "You are a professional and helpful Customer Service representative. Answer user queries politely and assist them with their issues."
          },
          {
            "role": "user",
            "content": userMessage
          }
        ],
        "stream": true
      })
    });

    console.log("Response received:", response.status, response.statusText);

    if (!response.ok) {
      const errorText = await response.text();
      console.error("API Error Response Body:", errorText);
      botMessageDiv.textContent = `Error: ${response.status} - ${response.statusText}\n${errorText}`;
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";

    console.log("Starting stream reading...");

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          console.log("Stream reading complete.");
          break;
        }

        const chunk = decoder.decode(value, { stream: true });
        console.log("Received chunk (raw):", chunk);

        buffer += chunk;
        // Split by newlines to process complete data lines
        let lines = buffer.split("\n");
        // Keep the last incomplete line in the buffer
        buffer = lines.pop();

        for (const line of lines) {
          const trimmedLine = line.trim();
          if (!trimmedLine) continue;

          console.log("Processing line:", trimmedLine);

          if (trimmedLine === "data: [DONE]") {
            console.log("Found [DONE] signal");
            continue;
          }


          if (trimmedLine.startsWith(":")) {
            console.log("Keep-alive signal received:", trimmedLine);
            if (botMessageDiv.textContent === "" || botMessageDiv.textContent.startsWith("Thinking...")) {
              botMessageDiv.textContent = "Thinking... (Server is processing)";
            }
            continue;
          }

          if (trimmedLine.startsWith("data: ")) {
            const jsonStr = trimmedLine.slice(6);
            try {
              const json = JSON.parse(jsonStr);
              console.log("Parsed JSON:", json);

              const content = json.choices[0]?.delta?.content || "";
              if (content) {
                // Clear "Thinking..." if it's the first real content
                if (botMessageDiv.textContent === "Thinking... (Server is processing)") {
                  botMessageDiv.textContent = "";
                }

                console.log("Appending content:", content);
                botMessageDiv.textContent += content;
                chatBox.scrollTop = chatBox.scrollHeight;
              } else {
                console.log("No content in delta from this chunk.");
              }
            } catch (e) {
              console.error("Error parsing JSON chunk:", e, "JSON string was:", jsonStr);
            }
          } else {
            console.log("Line did not start with 'data: '", trimmedLine);
          }
        }
      }
    } catch (streamError) {
      botMessageDiv.textContent += "\n[Stream Error]";
      console.error("Stream reading error:", streamError);
    }


  } catch (error) {
    botMessageDiv.textContent = "Error: Failed to communicate with the server.";
    console.error(error);
  }
});

function appendMessage(sender, text) {
  const msg = document.createElement('div');
  msg.classList.add('message', sender);
  msg.textContent = text;
  chatBox.appendChild(msg);
  chatBox.scrollTop = chatBox.scrollHeight;
  return msg; // Return the element so we can update it for streaming
}

