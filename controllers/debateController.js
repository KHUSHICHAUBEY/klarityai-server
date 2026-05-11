const Groq = require("groq-sdk");
const Debate = require("../models/Debate");
const User = require("../models/User");

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

const TONE_PROMPTS = {
  formal: "You are a highly articulate debate expert. Use formal, professional language with strong logical arguments.",
  casual: "You are a friendly but persuasive debater. Use simple, conversational language that anyone can understand.",
  savage: "You are a savage, witty debater. Use sharp, bold language with sarcastic comebacks and brutal logic.",
};

// POST /api/debate/start
// Creates debate in DB and streams all rounds
const startDebate = async (req, res) => {
  const { topic, tone = "formal" } = req.body;

  if (!topic)
    return res.status(400).json({ message: "Topic is required" });

  // Set headers for SSE streaming
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  try {
    // Create debate in DB
    const debate = await Debate.create({
      topic,
      tone,
      messages: [],
      createdBy: req.user.id,
    });

    // Update user stats
    await User.findByIdAndUpdate(req.user.id, {
      $inc: { debatesCreated: 1 },
    });

    // Send debate ID to frontend first
    res.write(`data: ${JSON.stringify({ type: "debate_id", debateId: debate._id })}\n\n`);

    const toneInstruction = TONE_PROMPTS[tone] || TONE_PROMPTS.formal;
    const totalRounds = 3;

    // Run 3 rounds — FOR then AGAINST each round
    for (let round = 1; round <= totalRounds; round++) {
      for (const side of ["FOR", "AGAINST"]) {

        // Tell frontend which side is speaking
        res.write(`data: ${JSON.stringify({ type: "turn_start", side, round })}\n\n`);

        const sideInstruction =
          side === "FOR"
            ? `You are arguing strongly FOR the topic: "${topic}". Make compelling points in favor.`
            : `You are arguing strongly AGAINST the topic: "${topic}". Make compelling points against it.`;

        const roundContext =
          round > 1
            ? `This is round ${round} of ${totalRounds}. Build on previous arguments and counter the opponent.`
            : `This is the opening round. Introduce your strongest argument.`;

        let fullContent = "";

        const stream = await groq.chat.completions.create({
          model: "llama-3.3-70b-versatile",
          messages: [
            { role: "system", content: `${toneInstruction} ${sideInstruction} Keep your argument to 3-4 sentences max. ${roundContext}` },
            { role: "user", content: `Debate topic: ${topic}. Give your round ${round} argument.` },
          ],
          stream: true,
          max_tokens: 150,
        });

        // Stream each word/chunk to frontend
        for await (const chunk of stream) {
          const token = chunk.choices[0]?.delta?.content || "";
          if (token) {
            fullContent += token;
            res.write(`data: ${JSON.stringify({ type: "token", side, round, token })}\n\n`);
          }
        }

        // Save this turn to DB
        await Debate.findByIdAndUpdate(debate._id, {
          $push: {
            messages: { side, round, content: fullContent },
          },
        });

        res.write(`data: ${JSON.stringify({ type: "turn_end", side, round })}\n\n`);

        // Small pause between turns for better UX
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    }

    // Mark debate as completed
    // Generate AI Verdict
res.write(`data: ${JSON.stringify({ type: "verdict_start" })}\n\n`);

const allMessages = await Debate.findById(debate._id).select('messages');
const forArgs = allMessages.messages.filter(m => m.side === 'FOR').map((m, i) => `Round ${m.round} FOR: ${m.content}`).join('\n\n');
const againstArgs = allMessages.messages.filter(m => m.side === 'AGAINST').map((m, i) => `Round ${m.round} AGAINST: ${m.content}`).join('\n\n');

const verdictStream = await groq.chat.completions.create({
  model: "llama-3.3-70b-versatile",
  messages: [
    {
      role: "system",
      content: "You are an objective debate judge. Analyze both sides fairly and give a clear verdict."
    },
    {
      role: "user",
      content: `Topic: "${topic}"

FOR arguments:
${forArgs}

AGAINST arguments:
${againstArgs}

As an objective judge, analyze both sides and provide:
1. Which side argued more effectively and why (2 sentences)
2. The strongest argument made in the entire debate (1 sentence)
3. The weakest argument made (1 sentence)
4. Your final verdict (1 sentence)

Keep total response under 150 words. Be direct and fair.`
    }
  ],
  stream: true,
  max_tokens: 200,
});

let verdictText = '';
for await (const chunk of verdictStream) {
  const token = chunk.choices[0]?.delta?.content || '';
  if (token) {
    verdictText += token;
    res.write(`data: ${JSON.stringify({ type: "verdict_token", token })}\n\n`);
  }
}

// Save verdict and mark complete
await Debate.findByIdAndUpdate(debate._id, {
  status: "completed",
  verdict: verdictText
});

res.write(`data: ${JSON.stringify({ type: "debate_complete", debateId: debate._id })}\n\n`);
res.end();

  } catch (error) {
    console.error("Debate error:", error.message);
    res.write(`data: ${JSON.stringify({ type: "error", message: error.message })}\n\n`);
    res.end();
  }
};

// POST /api/debate/vote/:id
const voteDebate = async (req, res) => {
  const { vote } = req.body; // "for" or "against"
  const { id } = req.params;

  if (!["for", "against"].includes(vote))
    return res.status(400).json({ message: "Vote must be 'for' or 'against'" });

  try {
    const update =
      vote === "for"
        ? { $inc: { forVotes: 1 } }
        : { $inc: { againstVotes: 1 } };

    const debate = await Debate.findByIdAndUpdate(id, update, { new: true });

    if (!debate)
      return res.status(404).json({ message: "Debate not found" });

    await User.findByIdAndUpdate(req.user.id, {
      $inc: { votesGiven: 1 },
    });

    res.status(200).json({
      message: "Vote recorded",
      forVotes: debate.forVotes,
      againstVotes: debate.againstVotes,
    });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// GET /api/debate/history
const getHistory = async (req, res) => {
  try {
    const debates = await Debate.find({ createdBy: req.user.id })
      .sort({ createdAt: -1 })
      .select("topic tone forVotes againstVotes status createdAt");

    res.status(200).json(debates);
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
};

// GET /api/debate/:id
const getDebate = async (req, res) => {
  try {
    const debate = await Debate.findById(req.params.id).populate(
      "createdBy",
      "username"
    );

    if (!debate)
      return res.status(404).json({ message: "Debate not found" });

    res.status(200).json(debate);
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
};

// GET /api/debate/leaderboard
const getLeaderboard = async (req, res) => {
  try {
    const debates = await Debate.find({ status: "completed" })
      .sort({ forVotes: -1, againstVotes: -1 })
      .limit(10)
      .select("topic forVotes againstVotes createdAt")
      .populate("createdBy", "username");

    res.status(200).json(debates);
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
};

module.exports = {
  startDebate,
  voteDebate,
  getHistory,
  getDebate,
  getLeaderboard,
};