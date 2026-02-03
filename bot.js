import { OpenRouter } from "@openrouter/sdk";

const openrouter = new OpenRouter({
  apiKey: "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"
});

async function main() {
  console.log("Customer Service Bot starting...\n");
  
  try {
    const stream = await openrouter.chat.send({
      model: "deepseek/deepseek-r1-0528:free",
      messages: [
        {
          "role": "system",
          "content": "You are a professional and helpful Customer Service representative. Answer user queries politely and assist them with their issues."
        },
        {
          "role": "user",
          "content": "What is the meaning of life?"
        }
      ],
      stream: true
    });

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content;
      if (content) {
        process.stdout.write(content);
      }
    }
    console.log("\n\n[End of response]");
  } catch (error) {
    console.error("Error communicating with OpenRouter:", error);
  }
}

main();
