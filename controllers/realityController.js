const Groq = require("groq-sdk");
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

const realityCheck = async (req, res) => {
  const { situation } = req.body;

  if (!situation)
    return res.status(400).json({ message: "Situation is required" });

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  try {
    const prompt = `You are a calm, objective, and rational life advisor. A user has shared a situation with them. Analyze it without any bias or emotion.

Respond in this EXACT format with these EXACT section headers:

PROS:
- List 3-4 genuine advantages or positive outcomes

CONS:
- List 3-4 genuine disadvantages or negative outcomes

RISKS:
- List 2-3 real risks the person should be aware of

NEUTRAL ADVICE:
Give 2-3 sentences of balanced, honest advice without pushing any direction. Be direct but kind.

VERDICT:
One sentence summary — what does the data suggest overall?

Situation: "${situation}"`;

    const stream = await groq.chat.completions.create({
      model: "llama-3.3-70b-versatile",
      messages: [
        { role: "system", content: "You are an objective life advisor. Always respond in the exact format requested. Be concise, honest, and balanced." },
        { role: "user", content: prompt }
      ],
      stream: true,
      max_tokens: 500,
    });

    for await (const chunk of stream) {
      const token = chunk.choices[0]?.delta?.content || "";
      if (token) {
        res.write(`data: ${JSON.stringify({ token })}\n\n`);
      }
    }

    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();

  } catch (error) {
    console.error("Reality check error:", error.message);
    res.write(`data: ${JSON.stringify({ error: error.message })}\n\n`);
    res.end();
  }
};

module.exports = { realityCheck };