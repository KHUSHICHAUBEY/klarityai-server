const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const connectDB = require("./config/db");

dotenv.config();
connectDB();

const app = express();

app.use(cors({ origin: ["http://localhost:5173", "https://thinklens-client.vercel.app", /\.vercel\.app$/ ], credentials: true }));
app.use(express.json());

app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/debate", require("./routes/debateRoutes"));
app.use("/api/reality", require("./routes/realityRoutes")); // 👈 new

app.get("/", (req, res) => res.send("KlarityAI API running"));

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));