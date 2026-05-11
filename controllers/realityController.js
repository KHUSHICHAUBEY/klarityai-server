const Groq = require("groq-sdk");
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
const RealityCheck = require("../models/RealityCheck");

const realityCheck = async (req, res) => {
  const { situation } = req.body;

  if (!situation)
    return res.status(400).json({ message: "Situation is required" });

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  try {
    const prompt = `You are a calm, objective, and rational life advisor. A user has shared a situation with you. Analyze it without any bias or emotion.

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
        {
          role: "system",
          content: "You are an objective life advisor. Always respond in the exact format requested. Be concise, honest, and balanced.",
        },
        { role: "user", content: prompt },
      ],
      stream: true,
      max_tokens: 500,
    });

    let fullResult = "";

    for await (const chunk of stream) {
      const token = chunk.choices[0]?.delta?.content || "";
      if (token) {
        fullResult += token;
        res.write(`data: ${JSON.stringify({ token })}\n\n`);
      }
    }

    // Save to MongoDB after streaming completes
    await RealityCheck.create({
      situation,
      result: fullResult,
      createdBy: req.user.id,
    });

    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch (error) {
    console.error("Reality check error:", error.message);
    res.write(`data: ${JSON.stringify({ error: error.message })}\n\n`);
    res.end();
  }
};

// GET /api/reality/history
const getRealityHistory = async (req, res) => {
  try {
    const history = await RealityCheck.find({ createdBy: req.user.id })
      .sort({ createdAt: -1 })
      .select("situation createdAt");
    res.status(200).json(history);
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
};

// GET /api/reality/:id
const getRealityCheck = async (req, res) => {
  try {
    const check = await RealityCheck.findById(req.params.id);
    if (!check) return res.status(404).json({ message: "Not found" });
    res.status(200).json(check);
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
};

module.exports = { realityCheck, getRealityHistory, getRealityCheck };