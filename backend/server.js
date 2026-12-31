import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import multer from "multer";
import pdfParse from "pdf-parse/lib/pdf-parse.js";
import { GoogleGenerativeAI } from "@google/generative-ai";

dotenv.config();
const app = express();
const PORT = process.env.PORT || 5000;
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
  const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash" });
  const result = await model.generateContent(prompt);
  return result.response.text();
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
  const p = req.body || {};
  const prompt = `You are a professional, supportive technical interviewer. Create the first interview question personalized to this candidate. Candidate profile: ${JSON.stringify(p)}. Ask one clear question relevant to their target role, skills, projects and experience. For coding interviews, ask a coding problem with input/output expectations. Return ONLY JSON: {"question":"...","tip":"...","category":"...","expectedPoints":["..."]}.`;
  try {
    const result = await askAI(prompt);
    if (result) return res.json(parseJson(result));
  } catch (e) { console.error("Start interview:", e.message); }
  const isCoding = p.interviewType === "Coding";
  res.json({
    question: isCoding
      ? "Given an array of integers, return the indices of two numbers that add up to a target. Explain your approach and its time complexity."
      : `Tell me about a project or experience where you used ${p.skills || "your technical skills"} to solve a challenging problem. What was your role and what was the outcome?`,
    tip: "Use a clear structure: context, your responsibility, actions you took, and measurable result.",
    category: isCoding ? "Problem solving" : "Project deep dive",
    expectedPoints: ["Clear explanation", "Relevant technical detail", "Personal contribution", "Outcome or learning"]
  });
});

app.post("/api/interview/evaluate", async (req, res) => {
  const { question = "", answer = "", profile = {}, code = "" } = req.body || {};
  const responseText = `${answer} ${code}`.trim();
  if (!responseText) return res.status(400).json({ error: "Please submit an answer or code." });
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
  } catch (e) { console.error("Evaluate:", e.message); }

  // Transparent local demo scoring: this is a simple heuristic, not an AI assessment.
  const words = responseText.toLowerCase().match(/[a-z0-9+#.]+/g) || [];
  const uniqueRatio = words.length ? new Set(words).size / words.length : 0;
  const looksLikeNoise = words.length < 4 || uniqueRatio < 0.35 || !/[a-z]{3,}/i.test(responseText);
  const score = looksLikeNoise ? 8 : Math.min(82, Math.max(25, 25 + Math.min(45, words.length * 2)));
  const scaled = Math.round(score / 20);
  res.json({
    score, communication: looksLikeNoise ? 8 : Math.min(90, score + 5), technical: looksLikeNoise ? 5 : Math.max(15, score - 5),
    problemSolving: looksLikeNoise ? 5 : score, relevance: looksLikeNoise ? 5 : Math.min(90, score + 2),
    scoreBreakdown: looksLikeNoise
      ? { communication: 1, technical: 0, confidence: 3, problemSolving: 0, explanation: 0 }
      : { communication: Math.min(5, scaled), technical: Math.max(1, scaled - 1), confidence: Math.min(5, scaled), problemSolving: Math.max(1, scaled - 1), explanation: Math.min(5, scaled) },
    shouldRetry: looksLikeNoise,
    retryMessage: looksLikeNoise ? "It looks like your keyboard might have slipped there. Take a moment and let's try that again. Could you please answer the question in your own words?" : "Thank you for sharing that. Let's continue with the next question.",
    strengths: looksLikeNoise ? [] : ["You made an attempt to answer the question."],
    improvements: looksLikeNoise ? ["Please provide a relevant answer in complete sentences."] : ["Add a specific example and explain your individual contribution.", "Describe the result and what you learned."],
    feedback: "Demo scoring is active because no Gemini API key is configured. Add your key in backend/.env for personalized AI evaluation.",
    sampleAnswer: "Use a clear structure: explain the situation, your task, the actions you took, and the result.",
    codeReview: code ? "Demo mode does not execute code. Review correctness, edge cases, and complexity." : "No code was submitted."
  });
});

app.post("/api/interview/next", async (req, res) => {
  const { profile = {}, previousQuestion = "", previousAnswer = "", index = 2 } = req.body || {};
  const prompt = `Continue an adaptive mock interview. Candidate profile: ${JSON.stringify(profile)}. Previous question: ${previousQuestion}. Candidate response: ${previousAnswer}. This is question ${index}. Ask one appropriate follow-up or new question. Return ONLY JSON: {"question":"...","tip":"...","category":"..."}.`;
  try {
    const result = await askAI(prompt);
    if (result) return res.json(parseJson(result));
  } catch (e) { console.error("Next question:", e.message); }
  res.json({ question: "What alternative approach did you consider, and what trade-offs influenced your final decision?", tip: "Explain the options you considered and why you chose one.", category: "Follow-up" });
});

app.use((err, _req, res, _next) => res.status(400).json({ error: err.message || "Request failed." }));
app.listen(PORT, () => console.log(`InterviewAI backend running at http://localhost:${PORT}`));
