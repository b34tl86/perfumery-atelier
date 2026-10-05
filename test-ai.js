require('dotenv').config({ path: '.env.local' });
const { generateText } = require('ai');
const { createGoogleGenerativeAI } = require('@ai-sdk/google');

async function run() {
  const google = createGoogleGenerativeAI({ apiKey: process.env.GOOGLE_GENERATIVE_AI_API_KEY });
  try {
    const res = await generateText({
      model: google('gemini-3.8-flash'),
      prompt: 'Hello',
    });
    console.log(res.text);
  } catch (e) {
    console.error('Error:', e.message);
  }
}
run();
