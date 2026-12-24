import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import multer from "multer";
import pdfParse from "pdf-parse/lib/pdf-parse.js";
import { GoogleGenerativeAI } from "@google/generative-ai";

dotenv.config();
const app = express();
const PORT = process.env.PORT || 5000;
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";
app.use(cors({ origin: process.env.FRONTEND_URL || "http://localhost:5173" }));
app.use(express.json({ limit: "2mb" }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype !== "application/pdf") return cb(new Error("Please upload a PDF file."));
    cb(null, true);
  }
});

const genAI = process.env.GEMINI_API_KEY ? new GoogleGenerativeAI(process.env.GEMINI_API_KEY) : null;

async function askAI(prompt) {
  if (!genAI) return null;
  const model = genAI.getGenerativeModel({ model: GEMINI_MODEL });
  const result = await model.generateContent(prompt);
  return result.response.text();
}
function reportGeminiError(res, operation, error) {
  console.error(`${operation}:`, error.message);
  return res.status(502).json({
    error: "Gemini could not generate a response. Check GEMINI_API_KEY and GEMINI_MODEL in backend/.env, then restart the backend."
  });
}
function requireGemini(res) {
  if (genAI) return true;
  res.status(503).json({
    error: "Live Gemini AI is not configured. Copy backend/.env.example to backend/.env, set GEMINI_API_KEY there, and restart the backend."
  });
  return false;
}
function parseJson(raw) {
  const clean = raw.replace(/```json|```/g, "").trim();
  const first = clean.indexOf("{");
  const last = clean.lastIndexOf("}");
  return JSON.parse(clean.slice(first, last + 1));
}
function safeText(value, fallback = "") {
  return typeof value === "string" ? value.slice(0, 12000) : fallback;
}

app.get("/api/health", (_req, res) => res.json({ status: "ok", aiEnabled: Boolean(genAI) }));

app.post("/api/resume/parse", upload.single("resume"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: "Choose a PDF resume first." });
    const parsed = await pdfParse(req.file.buffer);
    const resumeText = (parsed.text || "").slice(0, 18000);
    if (!resumeText.trim()) return res.status(422).json({ error: "No readable text found. Please use a text-based PDF resume." });
    let extracted = { fullName: "", email: "", phone: "", skills: "", education: "", experience: "", projects: "" };
    if (genAI) {
      try {
        const prompt = `Extract information from this resume. Return ONLY JSON with keys fullName,email,phone,skills,education,experience,projects. Use strings, do not invent missing details. Resume:\n${resumeText}`;
        extracted = { ...extracted, ...parseJson(await askAI(prompt)) };
      } catch (e) { console.error("Resume AI extraction:", e.message); }
    } else {
      extracted.email = (resumeText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i) || [""])[0];
      extracted.phone = (resumeText.match(/(?:\+?\d[\d\s().-]{8,}\d)/) || [""])[0];
      extracted.skills = (resumeText.match(/(?:skills|technical skills)[:\s]+([^\n]+)/i) || ["", ""])[1];
    }
    res.json({ message: "Resume text extracted.", extracted, resumeText, aiEnabled: Boolean(genAI) });
  } catch (e) {
    res.status(400).json({ error: e.message || "Unable to read this PDF." });
  }
});

app.post("/api/interview/start", async (req, res) => {
  if (!requireGemini(res)) return;
  const p = req.body || {};
  const prompt = `You are a professional, supportive technical interviewer. Create the first interview question personalized to this candidate. Candidate profile: ${JSON.stringify(p)}. Ask one clear question relevant to their target role, skills, projects and experience. For coding interviews, ask a coding problem with input/output expectations. Return ONLY JSON: {"question":"...","tip":"...","category":"...","expectedPoints":["..."]}.`;
  try {
    const result = await askAI(prompt);
    if (result) return res.json(parseJson(result));
    return reportGeminiError(res, "Start interview", new Error("Gemini returned an empty response."));
  } catch (e) {
    return reportGeminiError(res, "Start interview", e);
  }
});

app.post("/api/interview/evaluate", async (req, res) => {
  const { question = "", answer = "", profile = {}, code = "" } = req.body || {};
  const responseText = `${answer} ${code}`.trim();
  if (!responseText) return res.status(400).json({ error: "Please submit an answer or code." });
  if (!requireGemini(res)) return;
  const prompt = `Evaluate this mock interview response fairly and constructively. Candidate profile: ${JSON.stringify(profile)}. Question: ${question}. Candidate answer: ${answer}. Code if any: ${code}. Return ONLY JSON with these exact fields: {"score":number 0-100,"communication":number 0-100,"technical":number 0-100,"problemSolving":number 0-100,"relevance":number 0-100,"scoreBreakdown":{"communication":integer 0-5,"technical":integer 0-5,"confidence":integer 0-5,"problemSolving":integer 0-5,"explanation":integer 0-5},"shouldRetry":boolean,"retryMessage":"short supportive interviewer message; if answer is unclear or irrelevant, invite the candidate to try again","strengths":["..."],"improvements":["..."],"feedback":"...","sampleAnswer":"...","codeReview":"..."}. Score the actual response, not its length. Gibberish, unrelated text, or an empty-quality answer should receive very low scores and shouldRetry=true. Do not claim code was executed.`;
  try {
    const result = await askAI(prompt);
    if (result) {
      const evaluation = parseJson(result);
      const b = evaluation.scoreBreakdown || {};
      evaluation.scoreBreakdown = {
        communication: Math.max(0, Math.min(5, Number(b.communication ?? Math.round((evaluation.communication || 0) / 20)))),
        technical: Math.max(0, Math.min(5, Number(b.technical ?? Math.round((evaluation.technical || 0) / 20)))),
        confidence: Math.max(0, Math.min(5, Number(b.confidence ?? Math.round((evaluation.communication || 0) / 20)))),
        problemSolving: Math.max(0, Math.min(5, Number(b.problemSolving ?? Math.round((evaluation.problemSolving || 0) / 20)))),
        explanation: Math.max(0, Math.min(5, Number(b.explanation ?? Math.round((evaluation.relevance || 0) / 20))))
      };
      evaluation.shouldRetry = Boolean(evaluation.shouldRetry);
      evaluation.retryMessage = safeText(evaluation.retryMessage, evaluation.shouldRetry ? "Let's try that once more. Please give a clearer, more relevant answer." : "Thank you. Let's move to the next question.");
      return res.json(evaluation);
    }
    return reportGeminiError(res, "Evaluate", new Error("Gemini returned an empty response."));
  } catch (e) {
    return reportGeminiError(res, "Evaluate", e);
  }
});

app.post("/api/interview/next", async (req, res) => {
  if (!requireGemini(res)) return;
  const { profile = {}, previousQuestion = "", previousAnswer = "", index = 2 } = req.body || {};
  const prompt = `Continue an adaptive mock interview. Candidate profile: ${JSON.stringify(profile)}. Previous question: ${previousQuestion}. Candidate response: ${previousAnswer}. This is question ${index}. Ask one appropriate follow-up or new question. Return ONLY JSON: {"question":"...","tip":"...","category":"..."}.`;
  try {
    const result = await askAI(prompt);
    if (result) return res.json(parseJson(result));
    return reportGeminiError(res, "Next question", new Error("Gemini returned an empty response."));
  } catch (e) {
    return reportGeminiError(res, "Next question", e);
  }
});

app.use((err, _req, res, _next) => res.status(400).json({ error: err.message || "Request failed." }));
app.listen(PORT, () => console.log(`InterviewAI backend running at http://localhost:${PORT}`));
