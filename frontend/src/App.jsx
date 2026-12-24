import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, ArrowRight, BrainCircuit, BriefcaseBusiness, Building2, Check, ChevronDown,
  CircleHelp, Clock3, Code2, FileText, GraduationCap, Lightbulb, LoaderCircle,
  MapPin, Mic2, Plus, Rocket, Sparkles, Target, Trash2, UploadCloud, UserRound,
  Wrench, X, Zap, Trophy, Download, RotateCcw
} from "lucide-react";
import { Radar } from "react-chartjs-2";
import { Chart as ChartJS, RadialLinearScale, PointElement, LineElement, Filler, Tooltip } from "chart.js";
ChartJS.register(RadialLinearScale, PointElement, LineElement, Filler, Tooltip);

const API = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
const STEPS = [
  { key:"personal", label:"PERSONAL", title:"Personal Information", icon:UserRound, desc:"Let's start with the basics." },
  { key:"education", label:"EDUCATION", title:"Education Details", icon:GraduationCap, desc:"Tell us about your academic background." },
  { key:"experience", label:"EXPERIENCE", title:"Professional Experience", icon:BriefcaseBusiness, desc:"Share internships, jobs, or practical experience." },
  { key:"target", label:"TARGET", title:"Your Target Role", icon:Target, desc:"Choose the opportunity you are preparing for." },
  { key:"skills", label:"SKILLS", title:"Technical Skills", icon:Wrench, desc:"Select the technologies you want to be interviewed on." },
  { key:"projects", label:"PROJECTS", title:"Project Experience", icon:Rocket, desc:"Showcase the work you have built." },
  { key:"difficulty", label:"DIFFICULTY", title:"Interview Difficulty", icon:Zap, desc:"Choose the level that challenges you." },
  { key:"duration", label:"DURATION", title:"Interview Duration", icon:Clock3, desc:"Set the length of your practice session." }
];
const initial = {
  fullName:"", email:"", phone:"", location:"", summary:"",
  college:"", degree:"B.Tech", branch:"Computer Engineering", graduationYear:"2027", cgpa:"", coursework:"",
  experienceLevel:"Fresher", yearsExperience:"0", experiences:[],
  company:"Google", role:"Frontend Developer", careerLevel:"Entry Level", interviewType:"Technical", jobDescription:"",
  skills:"JavaScript, React, HTML, CSS, Python", skillLevels:{}, projects:[],
  difficulty:"Medium", duration:"30", questionCount:"10", includeCoding:true, includeFollowups:true,
  resumeName:"", resumeText:""
};

function App(){
  const [profile,setProfile]=useState(initial);
  const [step,setStep]=useState(0);
  const [page,setPage]=useState("home");
  const [resumeBusy,setResumeBusy]=useState(false);
  const [resumeMsg,setResumeMsg]=useState("");
  const [error,setError]=useState("");
  const [aiEnabled,setAiEnabled]=useState(false);
  const [busy,setBusy]=useState(false);
  const [question,setQuestion]=useState(null);
  const [answer,setAnswer]=useState("");
  const [code,setCode]=useState("");
  const [questionNo,setQuestionNo]=useState(1);
  const [report,setReport]=useState(null);
  const [messages,setMessages]=useState([]);
  const [evaluations,setEvaluations]=useState([]);
  const [activeMode,setActiveMode]=useState("INTRODUCTION");
  const [secondsLeft,setSecondsLeft]=useState(15*60);
  const [history,setHistory]=useState(()=>JSON.parse(localStorage.getItem("iai-history")||"[]"));
  const fileRef=useRef(null);

  useEffect(()=>{fetch(`${API}/health`).then(r=>r.json()).then(d=>setAiEnabled(d.aiEnabled)).catch(()=>{});},[]);
  useEffect(()=>{localStorage.setItem("iai-history",JSON.stringify(history));},[history]);
  useEffect(()=>{if(page!=="interview")return;const timer=setInterval(()=>setSecondsLeft(v=>Math.max(0,v-1)),1000);return()=>clearInterval(timer);},[page]);

  const update=(key,value)=>setProfile(p=>({...p,[key]:value}));
  const skillList=useMemo(()=>profile.skills.split(",").map(s=>s.trim()).filter(Boolean),[profile.skills]);

  function validateCurrent(){
    const required = {
      0:[["fullName","Enter your full name."],["email","Enter your email address."],["phone","Enter your phone number."]],
      1:[["college","Enter your college or university."],["degree","Select your degree."]],
      3:[["role","Select your target job role."]]
    }[step]||[];
    for(const [key,msg] of required){ if(!String(profile[key]||"").trim()){setError(msg);return false;} }
    if(step===0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email)){setError("Enter a valid email address.");return false;}
    setError("");return true;
  }
  function nextStep(){if(!validateCurrent())return;if(step<7)setStep(s=>s+1);else startInterview();}
  function previousStep(){setError("");if(step>0)setStep(s=>s-1);}
  async function uploadResume(file){
    if(!file)return;
    if(file.type!=="application/pdf"){setResumeMsg("Please choose a PDF file.");return;}
    setResumeBusy(true);setResumeMsg("Reading your resume...");
    const fd=new FormData();fd.append("resume",file);
    try{
      const r=await fetch(`${API}/resume/parse`,{method:"POST",body:fd});
      const data=await r.json();if(!r.ok)throw new Error(data.error||"Resume upload failed.");
      const x=data.extracted||{};
      setProfile(p=>({...p,
        fullName:x.fullName||p.fullName,email:x.email||p.email,phone:x.phone||p.phone,
        skills:x.skills||p.skills,summary:x.experience||p.summary,
        resumeName:file.name,resumeText:data.resumeText||""
      }));
      setResumeMsg(data.aiEnabled?"Resume parsed and details auto-filled. Review every field before continuing.":"Resume text extracted. Basic details were detected; please review and complete the fields.");
    }catch(e){setResumeMsg(e.message+" You can still fill the form manually.");}
    finally{setResumeBusy(false);}
  }
  function addExperience(){update("experiences",[...profile.experiences,{title:"",organization:"",duration:"",description:""}]);}
  function patchExperience(i,key,value){update("experiences",profile.experiences.map((x,n)=>n===i?{...x,[key]:value}:x));}
  function addProject(){update("projects",[...profile.projects,{name:"",tech:"",description:"",link:""}]);}
  function patchProject(i,key,value){update("projects",profile.projects.map((x,n)=>n===i?{...x,[key]:value}:x));}

  async function startInterview(){
    setBusy(true);setError("");
    try{
      const r=await fetch(`${API}/interview/start`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(profile)});
      const d=await r.json();if(!r.ok)throw new Error(d.error||"Could not start interview.");
      setQuestion(d);setQuestionNo(1);setAnswer("");setCode("");setReport(null);setEvaluations([]);setActiveMode("INTRODUCTION");setSecondsLeft(Number(profile.duration)*60);setMessages([{id:1,from:"ai",text:`Hello ${profile.fullName}! Welcome, and thank you for taking the time to speak with me today. My name is Alex, and I'll be your interviewer for the ${profile.role} role at ${profile.company}.

It's great to learn about your background. We'll move through a structured interview with introduction, technical, behavioral, coding, project, and HR questions.

Let's begin: ${d.question}`}]);setPage("interview");
    }catch(e){setError(e.message);}
    finally{setBusy(false);}
  }
  async function submitAnswer(){
    if(!answer.trim()&&!code.trim()){setError("Please write your answer before sending.");return;}
    const submitted=answer.trim()+(code.trim()?`\n\nCode: ${code.trim()}`:"");
    setMessages(m=>[...m,{id:Date.now(),from:"user",text:submitted}]);
    setBusy(true);setError("");
    try{
      const r=await fetch(`${API}/interview/evaluate`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({question:question.question,answer,code,profile})});
      const d=await r.json();if(!r.ok)throw new Error(d.error||"Evaluation failed.");
      const updated=[...evaluations,d];setEvaluations(updated);
      const nextIndex=questionNo+1;
      if(d.shouldRetry){
        setMessages(m=>[...m,{id:Date.now()+1,from:"ai",text:`${d.retryMessage}\n\n${question.question}`,evaluation:d}]);
      }else if(questionNo>=Number(profile.questionCount)){
        setMessages(m=>[...m,{id:Date.now()+1,from:"ai",text:"Thank you for your answer. That completes the planned questions. You can end the interview whenever you are ready to view your performance report.",evaluation:d}]);
      }else{
        const modes=["INTRODUCTION","TECHNICAL","BEHAVIORAL","CODING","PROJECT","HR"];
        const mode=modes[Math.min(modes.length-1,Math.floor((nextIndex-1)*modes.length/Number(profile.questionCount)))];
        const nr=await fetch(`${API}/interview/next`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({profile,previousQuestion:question.question,previousAnswer:submitted,index:nextIndex})});
        const nd=await nr.json();if(!nr.ok)throw new Error(nd.error||"Could not load next question.");
        setQuestion(nd);setQuestionNo(nextIndex);setActiveMode(mode);
        setMessages(m=>[...m,{id:Date.now()+1,from:"ai",text:nd.question,evaluation:d}]);
      }
      setAnswer("");setCode("");
    }catch(e){setError(e.message);}
    finally{setBusy(false);}
  }
  function endInterview(){
    const scores=evaluations;
    const avg=key=>scores.length?Math.round(scores.reduce((a,x)=>a+(Number(x[key])||0),0)/scores.length):0;
    const all=(key)=>[...new Set(scores.flatMap(x=>Array.isArray(x[key])?x[key]:[]))];
    const last=scores[scores.length-1]||{};
    setReport({score:avg("score"),communication:avg("communication"),technical:avg("technical"),problemSolving:avg("problemSolving"),relevance:avg("relevance"),strengths:all("strengths"),improvements:all("improvements"),feedback:`Your overall score is based on ${scores.length} evaluated response(s). ${last.feedback||"Keep practicing to improve consistency."}`,sampleAnswer:last.sampleAnswer||"Use a clear structure: explain the context, your responsibility, the actions you took, and the result.",codeReview:last.codeReview||"Review code for correctness, edge cases, readability, and time complexity."});
    const item={id:Date.now(),name:profile.fullName,role:profile.role,company:profile.company,score:avg("score"),date:new Date().toLocaleDateString(),difficulty:profile.difficulty};
    setHistory(h=>[item,...h].slice(0,20));setPage("feedback");
  }
  function restart(){setPage("setup");setStep(0);setQuestion(null);setReport(null);setAnswer("");setCode("");setMessages([]);setEvaluations([]);setError("");}
  const progress=(step+1)/8*100;
  const StepIcon=STEPS[step].icon;

  return <div className="app">
    <header className="topbar">
      <button className="logo" onClick={()=>setPage("home")}><span className="logo-mark"><BrainCircuit size={19}/></span><span>INTERVIEW <b>AI</b></span></button>
      <nav className="home-nav"><button onClick={()=>setPage("home")}>HOME</button><button onClick={()=>document.getElementById("features")?.scrollIntoView({behavior:"smooth"})}>FEATURES</button><button onClick={()=>setPage("history")}>MY HISTORY</button></nav>
      <div className="topbar-right"><span className={`ai-status ${aiEnabled?"online":""}`}><i/>{aiEnabled?"GEMINI AI CONNECTED":"GEMINI KEY REQUIRED"}</span><button className="top-link" onClick={()=>setPage("setup")}>START INTERVIEW <ArrowRight size={14}/></button></div>
    </header>

    {page==="home"&&<main className="landing-shell">
      <section className="landing-hero"><div className="hero-copy"><div className="kicker"><span className="live-dot"/> AI-POWERED INTERVIEW COACH</div><h1>INTERVIEW <span>AI</span></h1><p className="hero-lead">Your AI-powered mock interview coach that simulates real interviews at top companies. Get instant feedback, personalized scoring, and a roadmap to your dream job.</p><div className="company-strip"><span>GOOGLE</span><span>MICROSOFT</span><span>AMAZON</span><span>META</span><span>APPLE</span><span>INFOSYS</span><span>TCS</span><span>DELOITTE</span></div><div className="hero-actions"><button className="next-btn" onClick={()=>{setStep(0);setError("");setPage("setup");}}>START INTERVIEW <ArrowRight size={17}/></button><button className="back-btn" onClick={()=>document.getElementById("features")?.scrollIntoView({behavior:"smooth"})}>LEARN MORE <ChevronDown size={16}/></button></div></div><div className="hero-visual"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="hero-core"><BrainCircuit size={76}/><span>AI</span></div><div className="float-card float-score"><small>LIVE PERFORMANCE</small><b>92<span>/100</span></b><i>↑ 12% improvement</i></div><div className="float-card float-feedback"><span className="mini-pulse"/> <b>AI FEEDBACK</b><small>Personalized insights</small></div><div className="float-card float-code"><Code2 size={17}/> <b>CODING ROUND</b></div></div></section>
      <section className="landing-stats"><div><b>20+</b><span>INTERVIEW TYPES</span></div><div><b>50+</b><span>TECH TOPICS</span></div><div><b>REAL-TIME</b><span>AI FEEDBACK</span></div><div><b>360°</b><span>SCORE ANALYSIS</span></div></section>
      <section className="landing-section" id="features"><div className="section-heading"><div className="kicker">BUILT FOR YOUR NEXT OPPORTUNITY</div><h2>Interview preparation,<br/><span>reimagined.</span></h2><p>Everything you need to ace your next interview, powered by advanced AI.</p></div><div className="feature-grid"><article><div className="feature-icon"><BrainCircuit/></div><h3>Realistic Conversations</h3><p>AI behaves like a human interviewer — asks follow-ups, cross-questions, and adapts to your answers.</p></article><article><div className="feature-icon"><Zap/></div><h3>Adaptive Difficulty</h3><p>Performing well? The AI increases difficulty. Struggling? It adjusts and helps you learn.</p></article><article><div className="feature-icon"><Target/></div><h3>Real-time Scoring</h3><p>Get scored on Communication, Technical Accuracy, Confidence, Problem Solving, and Explanation.</p></article><article><div className="feature-icon"><Code2/></div><h3>Coding Round</h3><p>Submit code directly in the chat. Get analysis on correctness, complexity, edge cases, and optimization.</p></article><article><div className="feature-icon"><UserRound/></div><h3>Behavioral + HR</h3><p>Practice behavioral questions, STAR method responses, and HR rounds with detailed feedback.</p></article><article><div className="feature-icon"><Rocket/></div><h3>Final Report & Roadmap</h3><p>Get a comprehensive competency analysis, hiring recommendation, and personalized improvement roadmap.</p></article></div></section>
      <section className="landing-section how-section"><div className="section-heading"><div className="kicker">SIMPLE. STRUCTURED. EFFECTIVE.</div><h2>How it <span>works.</span></h2><p>Four steps between you and a more confident interview.</p></div><div className="how-grid"><article><b>01</b><h3>Setup Profile</h3><p>Enter your skills, target role, company, and difficulty level.</p></article><article><b>02</b><h3>Start Interview</h3><p>AI conducts a realistic multi-round interview customized for you.</p></article><article><b>03</b><h3>Get Feedback</h3><p>Receive instant scores and detailed feedback after every answer.</p></article><article><b>04</b><h3>View Report</h3><p>Get your comprehensive analysis with competency chart and improvement plan.</p></article></div></section>
      <section className="landing-cta"><div className="kicker">YOUR NEXT CHAPTER STARTS HERE</div><h2>Ready to ace your <span>interview?</span></h2><p>Every mock interview brings you one step closer to your dream job.</p><button className="next-btn" onClick={()=>{setStep(0);setPage("setup");}}>START YOUR MOCK INTERVIEW <ArrowRight size={17}/></button></section>
    </main>}

    {page==="setup"&&<main className="setup-shell">
      <div className="intro"><div className="kicker">PERSONALIZED INTERVIEW EXPERIENCE</div><h1><span>{STEPS[step].title.split(" ")[0]}</span> {STEPS[step].title.split(" ").slice(1).join(" ")}</h1><p>{step===0?"Tell us about yourself so we can customize your interview experience.":STEPS[step].desc}</p></div>

      <section className="resume-panel">
        <div className="resume-icon"><FileText size={30}/></div><h2>Auto-Fill with Resume</h2>
        <p>Save time by uploading your PDF resume. We will extract your details automatically.</p>
        <input ref={fileRef} type="file" accept="application/pdf,.pdf" hidden onChange={e=>uploadResume(e.target.files?.[0])}/>
        <button className="upload-btn" onClick={()=>fileRef.current?.click()} disabled={resumeBusy}>{resumeBusy?<LoaderCircle className="spin"/>:<UploadCloud size={17}/>} {resumeBusy?"READING RESUME":"UPLOAD PDF RESUME"}</button>
        {resumeMsg&&<div className="resume-message">{resumeMsg}</div>}
        {profile.resumeName&&<div className="file-pill"><FileText size={14}/>{profile.resumeName}<Check size={14}/></div>}
      </section>

      <div className="stepper">
        {STEPS.map((s,i)=><button key={s.key} className={`step-node ${i===step?"active":i<step?"done":""}`} onClick={()=>{if(i<step){setStep(i);setError("");}}} disabled={i>step}>
          <span className="step-circle">{i<step?<Check size={13}/>:<i/>}</span><span className="step-label">{s.label}</span>
        </button>)}
      </div>
      <div className="progress-line"><span style={{width:`${progress}%`}}/></div>

      <section className="form-panel">
        <div className="panel-title"><span className="panel-icon"><StepIcon size={22}/></span><div><h2>{STEPS[step].title}</h2><p>{STEPS[step].desc}</p></div><span className="step-count">STEP 0{step+1} / 08</span></div>
        {step===0&&<div className="fields-grid">
          <Field label="FULL NAME" required><input value={profile.fullName} onChange={e=>update("fullName",e.target.value)} placeholder="Enter your full name"/></Field>
          <Field label="EMAIL ADDRESS" required><input type="email" value={profile.email} onChange={e=>update("email",e.target.value)} placeholder="you@example.com"/></Field>
          <Field label="PHONE NUMBER" required><input value={profile.phone} onChange={e=>update("phone",e.target.value)} placeholder="+91 00000 00000"/></Field>
          <Field label="CURRENT LOCATION"><input value={profile.location} onChange={e=>update("location",e.target.value)} placeholder="City, Country"/></Field>
          <Field label="PROFESSIONAL SUMMARY" wide><textarea rows="4" value={profile.summary} onChange={e=>update("summary",e.target.value)} placeholder="Briefly introduce yourself, your interests, and career goals..."/></Field>
        </div>}
        {step===1&&<div className="fields-grid">
          <Field label="COLLEGE / UNIVERSITY" required wide><input value={profile.college} onChange={e=>update("college",e.target.value)} placeholder="Enter your college or university name"/></Field>
          <Field label="DEGREE"><select value={profile.degree} onChange={e=>update("degree",e.target.value)}>{["B.Tech","B.E.","B.Sc.","BCA","MCA","M.Tech","M.E.","Diploma","Other"].map(x=><option>{x}</option>)}</select></Field>
          <Field label="BRANCH / SPECIALIZATION"><input value={profile.branch} onChange={e=>update("branch",e.target.value)} placeholder="e.g. Computer Engineering"/></Field>
          <Field label="GRADUATION YEAR"><select value={profile.graduationYear} onChange={e=>update("graduationYear",e.target.value)}>{Array.from({length:12},(_,i)=>String(2024+i)).map(x=><option>{x}</option>)}</select></Field>
          <Field label="CGPA / PERCENTAGE"><input value={profile.cgpa} onChange={e=>update("cgpa",e.target.value)} placeholder="e.g. 8.9 CGPA"/></Field>
          <Field label="RELEVANT COURSEWORK" wide><textarea rows="3" value={profile.coursework} onChange={e=>update("coursework",e.target.value)} placeholder="DSA, DBMS, OOP, Operating Systems..."/></Field>
        </div>}
        {step===2&&<div className="form-stack">
          <Field label="YOUR EXPERIENCE LEVEL"><div className="choice-grid three">{["Fresher","Student / Intern","Experienced"].map(x=><Choice key={x} active={profile.experienceLevel===x} onClick={()=>update("experienceLevel",x)} title={x} desc={x==="Fresher"?"No full-time experience":x==="Student / Intern"?"Internships and training":"Professional work history"}/>)}</div></Field>
          {profile.experienceLevel==="Experienced"&&<Field label="YEARS OF EXPERIENCE"><select value={profile.yearsExperience} onChange={e=>update("yearsExperience",e.target.value)}>{["1","2","3","4","5","6","7","8","9","10+"].map(x=><option>{x}</option>)}</select></Field>}
          <div className="repeat-heading"><div><h3>INTERNSHIPS / WORK HISTORY</h3><p>Add internships, part-time roles, or professional experience.</p></div><button className="small-add" onClick={addExperience}><Plus size={15}/> ADD EXPERIENCE</button></div>
          {profile.experiences.length===0&&<EmptyHint text="No experience added yet. That's completely fine for freshers."/ >}
          {profile.experiences.map((x,i)=><div className="repeat-card" key={i}><button className="remove-btn" onClick={()=>update("experiences",profile.experiences.filter((_,n)=>n!==i))}><Trash2 size={15}/></button><div className="fields-grid"><Field label="JOB TITLE"><input value={x.title} onChange={e=>patchExperience(i,"title",e.target.value)} placeholder="e.g. Web Development Intern"/></Field><Field label="COMPANY / ORGANIZATION"><input value={x.organization} onChange={e=>patchExperience(i,"organization",e.target.value)} placeholder="Organization name"/></Field><Field label="DURATION"><input value={x.duration} onChange={e=>patchExperience(i,"duration",e.target.value)} placeholder="e.g. Jun 2025 – Aug 2025"/></Field><Field label="RESPONSIBILITIES" wide><textarea rows="3" value={x.description} onChange={e=>patchExperience(i,"description",e.target.value)} placeholder="What did you work on? What did you learn?"/></Field></div></div>)}
        </div>}
        {step===3&&<div className="fields-grid">
          <Field label="TARGET COMPANY"><select value={profile.company} onChange={e=>update("company",e.target.value)}>{["Google","Microsoft","Amazon","Meta","Apple","Adobe","Infosys","TCS","Wipro","Accenture","Startup","Other"].map(x=><option>{x}</option>)}</select></Field>
          <Field label="TARGET JOB ROLE"><select value={profile.role} onChange={e=>update("role",e.target.value)}>{["Frontend Developer","Backend Developer","Full Stack Developer","Software Engineer","Data Scientist","Data Analyst","Machine Learning Engineer","Cloud Engineer","Cybersecurity Analyst","UI/UX Designer","Product Manager","Other"].map(x=><option>{x}</option>)}</select></Field>
          <Field label="CAREER LEVEL"><select value={profile.careerLevel} onChange={e=>update("careerLevel",e.target.value)}>{["Internship","Entry Level","Associate","Mid Level","Senior"].map(x=><option>{x}</option>)}</select></Field>
          <Field label="INTERVIEW TYPE"><select value={profile.interviewType} onChange={e=>update("interviewType",e.target.value)}>{["Technical","HR","Behavioral","Coding","Mixed"].map(x=><option>{x}</option>)}</select></Field>
          <Field label="JOB DESCRIPTION (OPTIONAL)" wide><textarea rows="5" value={profile.jobDescription} onChange={e=>update("jobDescription",e.target.value)} placeholder="Paste the job description here. AI will use it to personalize your interview..."/></Field>
        </div>}
        {step===4&&<div className="form-stack">
          <Field label="YOUR TECHNICAL SKILLS"><textarea rows="3" value={profile.skills} onChange={e=>update("skills",e.target.value)} placeholder="Separate skills with commas: JavaScript, React, Python..."/><small className="field-help">Separate each skill with a comma. You can edit the list freely.</small></Field>
          <div className="skills-preview"><div className="repeat-heading"><div><h3>SKILL PROFICIENCY</h3><p>Choose your confidence level for each skill.</p></div></div>
            {skillList.map(skill=><div className="skill-row" key={skill}><b>{skill}</b><div className="skill-levels">{["Beginner","Intermediate","Advanced"].map(level=><button className={profile.skillLevels[skill]===level?"selected":""} onClick={()=>update("skillLevels",{...profile.skillLevels,[skill]:level})}>{level}</button>)}</div></div>)}
          </div>
        </div>}
        {step===5&&<div className="form-stack">
          <div className="repeat-heading"><div><h3>YOUR PROJECT PORTFOLIO</h3><p>Add projects that demonstrate your practical skills.</p></div><button className="small-add" onClick={addProject}><Plus size={15}/> ADD PROJECT</button></div>
          {profile.projects.length===0&&<EmptyHint text="Add at least one project to help the AI interviewer ask relevant questions. You can also continue without adding one."/>}
          {profile.projects.map((x,i)=><div className="repeat-card" key={i}><button className="remove-btn" onClick={()=>update("projects",profile.projects.filter((_,n)=>n!==i))}><Trash2 size={15}/></button><div className="project-number">PROJECT 0{i+1}</div><div className="fields-grid"><Field label="PROJECT NAME"><input value={x.name} onChange={e=>patchProject(i,"name",e.target.value)} placeholder="e.g. AI Career Guidance Platform"/></Field><Field label="TECHNOLOGIES USED"><input value={x.tech} onChange={e=>patchProject(i,"tech",e.target.value)} placeholder="React, Python, Django..."/></Field><Field label="PROJECT DESCRIPTION" wide><textarea rows="3" value={x.description} onChange={e=>patchProject(i,"description",e.target.value)} placeholder="What problem does it solve? What was your contribution?"/></Field><Field label="GITHUB / LIVE LINK"><input value={x.link} onChange={e=>patchProject(i,"link",e.target.value)} placeholder="https://github.com/..."/></Field></div></div>)}
        </div>}
        {step===6&&<div className="form-stack"><div className="choice-grid three">{[
          ["Beginner","Start with fundamentals","Simple introductory questions"],
          ["Easy","Build your confidence","Core concepts and basics"],
          ["Medium","Balanced challenge","Practical and conceptual questions"],
          ["Hard","Push your limits","Complex scenarios and deeper reasoning"],
          ["Expert","Advanced assessment","System design and challenging problems"]
        ].map(([name,desc,sub])=><Choice key={name} active={profile.difficulty===name} onClick={()=>update("difficulty",name)} title={name} desc={desc} sub={sub}/>)}</div><div className="info-callout"><Lightbulb size={18}/><span>Our adaptive interviewer can adjust follow-up questions based on your answers when Gemini AI is connected.</span></div></div>}
        {step===7&&<div className="form-stack">
          <Field label="INTERVIEW DURATION"><div className="choice-grid four">{[["15","15 MIN"],["30","30 MIN"],["45","45 MIN"],["60","60 MIN"]].map(([v,l])=><Choice active={profile.duration===v} onClick={()=>update("duration",v)} title={l} desc={v==="15"?"Quick practice":v==="30"?"Standard session":v==="45"?"Deep practice":"Full simulation"}/>)}</div></Field>
          <Field label="NUMBER OF QUESTIONS"><div className="choice-grid four">{["5","10","15","20"].map(v=><Choice active={profile.questionCount===v} onClick={()=>update("questionCount",v)} title={`${v} QUESTIONS`} desc={v==="5"?"Quick round":v==="20"?"Extended round":"Practice set"}/>)}</div></Field>
          <div className="toggle-list"><Toggle title="Include coding questions" desc="Add a coding challenge when relevant to your role." value={profile.includeCoding} onChange={v=>update("includeCoding",v)}/><Toggle title="Enable follow-up questions" desc="Ask deeper questions based on your previous answers." value={profile.includeFollowups} onChange={v=>update("includeFollowups",v)}/></div>
          <div className="summary-box"><h3><Check size={17}/> YOUR INTERVIEW SUMMARY</h3><div className="summary-grid">{[["CANDIDATE",profile.fullName||"Not provided"],["ROLE",profile.role],["COMPANY",profile.company],["TYPE",profile.interviewType],["DIFFICULTY",profile.difficulty],["DURATION",`${profile.duration} minutes`],["QUESTIONS",profile.questionCount],["SKILLS",skillList.slice(0,4).join(", ")||"Not specified"]].map(([a,b])=><div><small>{a}</small><b>{b}</b></div>)}</div></div>
        </div>}
        {error&&<div className="error-box">{error}</div>}
        <div className="form-actions"><button className="back-btn" onClick={previousStep} disabled={step===0}><ArrowLeft size={16}/> BACK</button><div className="action-right"><span>{step+1} OF 8 STEPS</span><button className="next-btn" onClick={nextStep} disabled={busy}>{busy?<LoaderCircle className="spin"/>:step===7?<><Sparkles size={16}/> START INTERVIEW</>:<>NEXT <ArrowRight size={16}/></>}</button></div></div>
      </section>
      <div className="privacy-note"><Shield size={14}/> Your information is used to personalize this practice session. Review your resume details before proceeding.</div>
    </main>}

    {page==="interview"&&question&&<main className="chat-interview-shell">
      <div className="chat-toolbar"><div className="chat-tabs">{["INTRODUCTION","TECHNICAL","BEHAVIORAL","CODING","PROJECT","HR"].map(mode=><button key={mode} className={activeMode===mode?"selected":""} onClick={()=>setActiveMode(mode)}>{mode}</button>)}</div><div className="chat-controls"><span className="timer"><Clock3 size={16}/>{String(Math.floor(secondsLeft/60)).padStart(2,"0")}:{String(secondsLeft%60).padStart(2,"0")}</span><span className="chat-count">{questionNo}/{profile.questionCount}</span><button className="end-interview" onClick={endInterview}>END INTERVIEW</button></div></div>
      <section className="chat-window" aria-live="polite">{messages.map(m=><div key={m.id} className={`chat-message ${m.from}`}><div className="chat-author">{m.from==="ai"?<><BrainCircuit size={14}/> INTERVIEWAI</>:"YOU"}</div><p>{m.text}</p>{m.evaluation&&<div className="inline-evaluation"><div className="evaluation-heading"><span>✦ ANSWER EVALUATION</span><b>{m.evaluation.score||0}<small>/100</small></b></div><div className="evaluation-scores">{[["COMMUNICATION","communication"],["TECHNICAL","technical"],["CONFIDENCE","confidence"],["PROBLEM SOLVING","problemSolving"],["EXPLANATION","explanation"]].map(([label,key])=><div className="evaluation-score" key={key}><strong>{m.evaluation.scoreBreakdown?.[key]??0}</strong><span>{label}</span><i><em style={{width:`${((m.evaluation.scoreBreakdown?.[key]??0)/5)*100}%`}}/></i></div>)}</div><p className="evaluation-feedback">{m.evaluation.feedback}</p>{m.evaluation.shouldRetry&&<div className="retry-note">Please try again — your next response will also be evaluated.</div>}</div>}<small>{m.from==="ai"?"ALEX · AI INTERVIEWER":"YOUR RESPONSE"}</small></div>)}{busy&&<div className="typing-indicator">ALEX IS THINKING<span>•••</span></div>}</section>
      {error&&<div className="error-box chat-error">{error}</div>}
      <form className="chat-composer" onSubmit={e=>{e.preventDefault();submitAnswer();}}>{activeMode==="CODING"&&<textarea className="chat-code-input" value={code} onChange={e=>setCode(e.target.value)} placeholder="Write your code here..." rows="4" spellCheck="false"/>}<textarea value={answer} onChange={e=>setAnswer(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();submitAnswer();}}} placeholder="Type your answer..." rows="2"/><button type="submit" disabled={busy||(!answer.trim()&&!code.trim())} aria-label="Send answer">{busy?<LoaderCircle className="spin"/>:<ArrowRight/>}</button><div className="composer-hint">Text Mode · Press Shift+Enter for new line</div></form>
    </main>}

    
{page === "feedback" && report && (
  <main className="report-shell">
    <div className="report-heading">
      <div className="kicker">AI PERFORMANCE ANALYSIS</div>
      <h1>Your interview <span>report.</span></h1>
      <p>Your complete performance summary and personalized improvement plan.</p>
    </div>

    <div className="report-main-grid">
      <div className="score-panel">
        <div className="kicker">OVERALL INTERVIEW SCORE</div>
        <div className="score-gauge" style={{ "--score": `${report.score}%` }}>
          <div>
            <b>{report.score}</b>
            <small>/100</small>
          </div>
        </div>
        <h2>
          {report.score >= 80
            ? "Excellent response"
            : report.score >= 60
            ? "Good progress"
            : "Keep improving"}
        </h2>
        <p>{report.feedback}</p>
      </div>

      <div className="radar-panel">
        <div className="kicker">COMPETENCY BREAKDOWN</div>
        <div className="radar">
          <Radar
            data={{
              labels: ["Communication", "Technical", "Problem solving", "Relevance"],
              datasets: [{
                label: "Score",
                data: [
                  report.communication,
                  report.technical,
                  report.problemSolving,
                  report.relevance
                ],
                backgroundColor: "rgba(0,220,235,.14)",
                borderColor: "#13dce8",
                pointBackgroundColor: "#9a63ff",
                borderWidth: 2
              }]
            }}
            options={{
              maintainAspectRatio: false,
              scales: {
                r: {
                  min: 0,
                  max: 100,
                  ticks: { display: false },
                  grid: { color: "rgba(0,220,235,.13)" },
                  angleLines: { color: "rgba(0,220,235,.13)" },
                  pointLabels: {
                    color: "#aeb9c8",
                    font: { size: 11 }
                  }
                }
              },
              plugins: {
                legend: { display: false }
              }
            }}
          />
        </div>
      </div>

      <div className="feedback-grid">
        <Feedback title="STRENGTHS" icon={<Check />} items={report.strengths} />
        <Feedback title="AREAS TO IMPROVE" icon={<Target />} items={report.improvements} />
      </div>

      <div className="sample-panel">
        <div className="kicker">COACHING NOTES</div>
        <h3>Example of a stronger answer</h3>
        <p>{report.sampleAnswer}</p>

        {report.codeReview && (
          <>
            <h3>Code review</h3>
            <p>{report.codeReview}</p>
          </>
        )}
      </div>

      <div className="report-actions">
        <button className="next-btn" onClick={() => setPage("complete")}>
          VIEW COMPLETION SUMMARY <ArrowRight size={16} />
        </button>

        <button className="back-btn" onClick={restart}>
          <RotateCcw size={15} /> START NEW INTERVIEW
        </button>
      </div>
    </div>
  </main>
)}
 {page==="complete"&&<main className="complete-shell"><div className="complete-icon"><Trophy size={35}/></div><div className="kicker">SESSION COMPLETED</div><h1>Great work, <span>{profile.fullName.split(" ")[0]||"candidate"}.</span></h1><p>You completed your {profile.role} mock interview. Keep practicing to build confidence and consistency.</p><div className="complete-stats"><div><b>{evaluations.length}</b><small>ANSWERS EVALUATED</small></div><div><b>{profile.duration}m</b><small>SESSION LENGTH</small></div><div><b>{profile.difficulty}</b><small>DIFFICULTY</small></div></div><div className="complete-actions"><button className="next-btn" onClick={restart}>NEW INTERVIEW <ArrowRight size={16}/></button><button className="back-btn" onClick={()=>setPage("history")}>VIEW HISTORY</button></div></main>}

    {page==="history"&&<main className="history-shell"><button className="back-btn" onClick={restart}><ArrowLeft size={15}/> BACK TO SETUP</button><div className="report-heading"><div className="kicker">YOUR PRACTICE RECORD</div><h1>Interview <span>history.</span></h1><p>Your recent sessions are saved in this browser.</p></div><div className="history-list">{history.length?history.map(h=><div className="history-item" key={h.id}><div className="history-icon"><Trophy size={19}/></div><div className="history-info"><b>{h.role}</b><span>{h.company} · {h.date} · {h.difficulty}</span></div><strong>{h.score}<small>/100</small></strong></div>):<div className="empty-history"><BrainCircuit size={30}/><h3>No sessions yet</h3><p>Complete your first mock interview to see it here.</p><button className="next-btn" onClick={restart}>START PRACTICING <ArrowRight size={15}/></button></div>}</div></main>}

    <footer className="footer"><button className="logo" onClick={restart}><span className="logo-mark"><BrainCircuit size={17}/></span><span>INTERVIEW <b>AI</b></span></button><span>Practice with purpose. Interview with confidence.</span><span>© {new Date().getFullYear()} INTERVIEW AI</span></footer>
    <div className="bottom-glow"/>
  </div>;
}

function Field({label,required,wide,children}){return <label className={`field ${wide?"wide":""}`}><span>{label}{required&&<i> *</i>}</span>{children}</label>}
function Choice({active,onClick,title,desc,sub}){return <button type="button" className={`choice ${active?"active":""}`} onClick={onClick}><span className="choice-check">{active&&<Check size={12}/>}</span><b>{title}</b><small>{desc}</small>{sub&&<em>{sub}</em>}</button>}
function EmptyHint({text}){return <div className="empty-hint"><Lightbulb size={17}/>{text}</div>}
function Toggle({title,desc,value,onChange}){return <div className="toggle-row"><div><b>{title}</b><small>{desc}</small></div><button className={`toggle ${value?"on":""}`} onClick={()=>onChange(!value)}><i/></button></div>}
function Meta({label,value}){return <div className="meta-row"><small>{label}</small><b>{value||"—"}</b></div>}
function Feedback({title,icon,items=[]}){return <div className="feedback-panel"><h3>{icon} {title}</h3><ul>{(items||[]).map((x,i)=><li key={i}>{x}</li>)}</ul></div>}
function Shield({size}){return <span style={{display:"inline-flex"}}><Check size={size}/></span>}

export default App;
