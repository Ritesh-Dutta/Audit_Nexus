import React, { useState, useEffect, useRef } from 'react';
import { 
  Play, Pause, Wand2, MessageSquare, FileText, 
  AlertTriangle, CheckCircle, Video, Mic, Search, ShieldCheck,
  ZoomIn, ZoomOut, Edit3, Eye
} from 'lucide-react';
import SwimLane from './components/SwimLane';
import { 
  analyzeProcessText, chatAboutProcess, generateVeoVideo, 
  generateAudioSummary, generateStepIcon, verifyVendor 
} from './services/geminiService';
import { AnalysisResult, ProcessStep, AppState } from './types';

// Updated Default Text to match the "Accounts Receivable" example in the image request
const DEFAULT_TEXT = `Accounts Receivable (AR) Process Narrative:

1. The Credit Manager reviews the Aging Report annually to determine the Allowance for Doubtful Accounts (AFDA).
2. The Credit Department prepares a detailed analysis of the aged bucket allowance percentages based on a 3-year historical average of actual write-offs.
3. The CFO reviews and approves the updated Reserve Percentages.
4. The IT Administrator updates the approved reserve percentages in the ERP system configuration.
5. The Report Writer system automatically extracts receivable information by customer and sorts it into aging buckets based on invoice date.
6. The Revenue Accountant logs in and enters the Balance Sheet date as a parameter to run the AFDA Calculation Report.
7. The Revenue Accountant manually adjusts for unapplied cash and specific sales adjustments in the spreadsheet.
8. The Senior Accountant reviews the preliminary AFDA calculation and compares it to the General Ledger balance.
9. If there is a variance, the Revenue Accountant prepares a manual journal entry to adjust the AFDA reserve.
10. The Finance Director reviews the journal entry and supporting documentation before posting to the GL.`;

const App: React.FC = () => {
  // State
  const [inputText, setInputText] = useState(DEFAULT_TEXT);
  const [appState, setAppState] = useState<AppState>(AppState.IDLE);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
  const [activeStepIndex, setActiveStepIndex] = useState(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [selectedStep, setSelectedStep] = useState<ProcessStep | null>(null);
  const [chatInput, setChatInput] = useState("");
  const [chatHistory, setChatHistory] = useState<{role: string, text: string}[]>([]);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [isVideoLoading, setIsVideoLoading] = useState(false);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(1.0);
  const [viewMode, setViewMode] = useState<'edit' | 'trace'>('edit');
  
  // Refs
  const playbackInterval = useRef<number | null>(null);
  const traceViewRef = useRef<HTMLDivElement>(null);

  // --- Logic ---

  const handleAnalyze = async () => {
    setAppState(AppState.ANALYZING);
    try {
      const result = await analyzeProcessText(inputText);
      setAnalysisResult(result);
      setAppState(AppState.VISUALIZING);
      setViewMode('trace'); // Switch to trace view automatically
    } catch (error) {
      console.error(error);
      setAppState(AppState.ERROR);
    }
  };

  const handlePlayPause = () => {
    if (isPlaying) {
      if (playbackInterval.current) window.clearInterval(playbackInterval.current);
      setIsPlaying(false);
    } else {
      setIsPlaying(true);
      playbackInterval.current = window.setInterval(() => {
        setActiveStepIndex(prev => {
          if (!analysisResult) return -1;
          if (prev >= (analysisResult.processData.steps?.length || 0) - 1) {
            setIsPlaying(false);
            if (playbackInterval.current) window.clearInterval(playbackInterval.current);
            return prev;
          }
          return prev + 1;
        });
      }, 1500);
    }
  };

  const handleZoomIn = () => setZoomLevel(prev => Math.min(prev + 0.1, 2.0));
  const handleZoomOut = () => setZoomLevel(prev => Math.max(prev - 0.1, 0.5));

  const handleGenerateVideo = async () => {
    if (!analysisResult) return;
    setIsVideoLoading(true);
    try {
      const summary = analysisResult.executiveSummary.topFindings.join(". ");
      const url = await generateVeoVideo(summary);
      setVideoUrl(url);
    } catch (e) {
      alert("Failed to generate video. Ensure you have selected a paid API key via the dialog.");
    } finally {
      setIsVideoLoading(false);
    }
  };

  const handleTTS = async () => {
    if (!analysisResult || isAudioPlaying) return;
    const text = `COSO Assessment Executive Summary. Audit Opinion: ${analysisResult.executiveSummary.auditOpinion}. Overall Risk Score: ${analysisResult.executiveSummary.overallRiskScore}. ${analysisResult.executiveSummary.topFindings.join('. ')}`;
    
    try {
      const audioBuffer = await generateAudioSummary(text);
      if (audioBuffer) {
        const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
        const buffer = await ctx.decodeAudioData(audioBuffer);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.start(0);
        setIsAudioPlaying(true);
        source.onended = () => setIsAudioPlaying(false);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleChat = async () => {
    if (!chatInput.trim() || !analysisResult) return;
    const userMsg = chatInput;
    setChatHistory(prev => [...prev, { role: 'user', text: userMsg }]);
    setChatInput("");

    try {
      // Prepare history for API
      const historyForApi = chatHistory.map(h => ({
        role: h.role,
        parts: [{ text: h.text }]
      }));
      
      const response = await chatAboutProcess(historyForApi, userMsg, JSON.stringify(analysisResult.processData));
      setChatHistory(prev => [...prev, { role: 'model', text: response }]);
    } catch (e) {
      console.error(e);
    }
  };
  
  const handleGenerateIcon = async () => {
     if(selectedStep) {
         const icon = await generateStepIcon(selectedStep.description);
         if(icon) {
             const win = window.open();
             win?.document.write(`<img src="${icon}" />`);
         }
     }
  }

  // Scroll to step in Trace View when selected
  useEffect(() => {
    if (viewMode === 'trace' && selectedStep && traceViewRef.current) {
        const el = document.getElementById(`trace-step-${selectedStep.id}`);
        if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    }
  }, [selectedStep, viewMode]);

  // --- Render ---

  return (
    <div className="flex h-screen w-full bg-slate-50">
      
      {/* LEFT: Controls & Input */}
      <div className="w-1/3 min-w-[350px] max-w-[400px] flex flex-col border-r border-slate-200 bg-white h-full z-10 shadow-xl">
        <div className="p-6 border-b border-slate-100 bg-slate-900 text-white">
          <h1 className="text-2xl font-bold flex items-center gap-2 font-serif">
            <ShieldCheck size={28} className="text-red-500" />
            Audit Nexus
          </h1>
          <p className="text-xs text-slate-400 mt-1 uppercase tracking-widest">COSO Analytics Platform</p>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Input / Trace Section */}
          <section>
            <div className="flex justify-between items-center mb-2">
                <label className="text-sm font-bold text-slate-700">PROCESS NARRATIVE</label>
                {analysisResult && (
                    <div className="flex bg-slate-100 p-0.5 rounded-sm">
                        <button 
                            onClick={() => setViewMode('edit')}
                            className={`px-2 py-1 text-[10px] font-bold uppercase rounded-sm flex items-center gap-1 ${viewMode === 'edit' ? 'bg-white shadow text-slate-900' : 'text-slate-500'}`}
                        >
                            <Edit3 size={10} /> Raw
                        </button>
                        <button 
                            onClick={() => setViewMode('trace')}
                            className={`px-2 py-1 text-[10px] font-bold uppercase rounded-sm flex items-center gap-1 ${viewMode === 'trace' ? 'bg-white shadow text-blue-700' : 'text-slate-500'}`}
                        >
                            <Eye size={10} /> Trace
                        </button>
                    </div>
                )}
            </div>

            {viewMode === 'edit' ? (
                <textarea 
                  className="w-full h-48 p-3 text-sm border border-slate-300 rounded-sm focus:ring-2 focus:ring-blue-900 focus:outline-none resize-none font-mono bg-slate-50 shadow-inner text-slate-600"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Paste your process description here..."
                />
            ) : (
                <div ref={traceViewRef} className="w-full h-48 overflow-y-auto border border-slate-300 rounded-sm bg-slate-50 p-2 space-y-2 text-sm text-slate-600">
                    {analysisResult?.processData.steps?.map((step) => (
                        <div 
                            key={step.id} 
                            id={`trace-step-${step.id}`}
                            onClick={() => setSelectedStep(step)}
                            className={`p-2 rounded cursor-pointer transition-colors border-l-4 ${selectedStep?.id === step.id ? 'bg-blue-100 border-blue-600 text-slate-900' : 'border-transparent hover:bg-slate-100'}`}
                        >
                            <span className="font-bold text-xs text-slate-400 block mb-1">Step {step.sequence}</span>
                            {step.sourceQuote || step.description}
                        </div>
                    ))}
                </div>
            )}

            <button 
              onClick={handleAnalyze}
              disabled={appState === AppState.ANALYZING}
              className="mt-3 w-full bg-blue-900 hover:bg-blue-800 text-white py-3 rounded-sm font-bold transition-colors flex items-center justify-center gap-2 uppercase tracking-wide text-xs"
            >
              {appState === AppState.ANALYZING ? (
                 <span className="animate-spin">⌛</span>
              ) : <Wand2 size={16} />}
              {appState === AppState.ANALYZING ? "Running COSO Analysis..." : "Analyze Process"}
            </button>
          </section>

          {/* Executive Summary Card */}
          {analysisResult && (
            <section className="bg-white border-2 border-slate-200 text-slate-800 rounded-sm p-5 shadow-sm relative overflow-hidden">
               <div className="absolute top-0 right-0 p-4 opacity-5">
                 <ShieldCheck size={80} />
               </div>
               <h3 className="text-xs font-bold uppercase tracking-widest text-slate-500 mb-3 border-b border-slate-100 pb-2">Audit Findings</h3>
               
               <div className="flex justify-between items-end mb-4">
                 <div>
                    <span className="text-3xl font-serif font-bold text-slate-900">{analysisResult.executiveSummary.overallRiskScore}</span>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Risk Score</span>
                 </div>
                 <div className="text-right">
                    <span className="text-sm font-bold text-blue-900 bg-blue-50 px-2 py-1 rounded">{analysisResult.executiveSummary.auditOpinion}</span>
                 </div>
               </div>
               
               <div className="space-y-2 mb-4">
                 {analysisResult.executiveSummary.topFindings.map((finding, i) => (
                   <div key={i} className="flex items-start gap-2 text-xs text-slate-700 border-l-2 border-red-500 pl-2">
                     <span className="font-medium">{finding}</span>
                   </div>
                 ))}
               </div>

               <div className="flex gap-2">
                  <button onClick={handleTTS} disabled={isAudioPlaying} className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 py-2 rounded-sm text-xs font-bold flex items-center justify-center gap-1 transition-colors uppercase">
                    <Mic size={12} /> {isAudioPlaying ? "Playing..." : "Read Out"}
                  </button>
                  <button 
                    onClick={handleGenerateVideo}
                    disabled={isVideoLoading}
                    className="flex-1 bg-slate-800 hover:bg-slate-700 text-white py-2 rounded-sm text-xs font-bold flex items-center justify-center gap-1 transition-colors uppercase"
                  >
                    <Video size={12} /> {isVideoLoading ? "Creating..." : "Video"}
                  </button>
               </div>
            </section>
          )}

          {/* Chat Interface */}
          {analysisResult && (
            <section className="flex flex-col h-64 border border-slate-300 rounded-sm overflow-hidden bg-slate-50">
               <div className="bg-slate-200 p-3 border-b border-slate-300 flex items-center gap-2">
                 <MessageSquare size={14} className="text-slate-600" />
                 <span className="text-xs font-bold text-slate-700 uppercase">COSO Assistant</span>
               </div>
               <div className="flex-1 p-3 overflow-y-auto space-y-3 bg-white shadow-inner">
                  {chatHistory.map((msg, i) => (
                    <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[85%] p-2 rounded text-xs ${msg.role === 'user' ? 'bg-blue-900 text-white' : 'bg-slate-100 text-slate-800 border border-slate-200'}`}>
                        {msg.text}
                      </div>
                    </div>
                  ))}
               </div>
               <div className="p-2 border-t border-slate-200 bg-slate-100 flex gap-2">
                 <input 
                   className="flex-1 bg-white border border-slate-300 rounded-sm px-2 py-1 text-xs focus:outline-none focus:border-blue-900"
                   placeholder="Ask about Key Controls..."
                   value={chatInput}
                   onChange={e => setChatInput(e.target.value)}
                   onKeyDown={e => e.key === 'Enter' && handleChat()}
                 />
                 <button onClick={handleChat} className="bg-blue-900 text-white p-1 rounded-sm hover:bg-blue-800">
                   <Play size={12} />
                 </button>
               </div>
            </section>
          )}
        </div>
      </div>

      {/* RIGHT: Main Dashboard */}
      <div className="flex-1 flex flex-col h-full overflow-hidden relative">
        
        {/* Top Bar */}
        <div className="h-16 border-b border-slate-300 bg-white flex items-center justify-between px-8 shadow-sm z-10 shrink-0">
           <div className="flex items-center gap-4">
             <h2 className="font-bold text-slate-800 text-lg font-serif">
               {analysisResult ? analysisResult.processData.title : "Ready for Analysis"}
             </h2>
           </div>
           
           {analysisResult && (
             <div className="flex items-center gap-4">
                <div className="flex items-center gap-2 text-xs font-bold text-red-600 bg-red-50 border border-red-100 px-4 py-1.5 rounded-full">
                   <div className="w-2 h-2 rounded-full bg-red-600 animate-pulse"></div>
                   {analysisResult.processData?.steps?.filter(s => s.risk?.severity === 'high')?.length || 0} CRITICAL PRP
                </div>
                
                {/* Zoom Controls */}
                <div className="flex items-center gap-1 border-l border-r border-slate-200 px-4">
                  <button onClick={handleZoomOut} className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-sm" title="Zoom Out">
                    <ZoomOut size={16}/>
                  </button>
                  <span className="text-xs font-bold text-slate-400 w-10 text-center select-none">
                    {Math.round(zoomLevel * 100)}%
                  </span>
                  <button onClick={handleZoomIn} className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-sm" title="Zoom In">
                    <ZoomIn size={16}/>
                  </button>
                </div>

                <button 
                  onClick={handlePlayPause}
                  className={`flex items-center gap-2 px-4 py-2 rounded-sm font-bold text-xs uppercase tracking-wider transition-all border
                    ${isPlaying ? 'bg-white text-red-600 border-red-200 hover:bg-red-50' : 'bg-blue-900 text-white border-blue-900 hover:bg-blue-800'}
                  `}
                >
                  {isPlaying ? <><Pause size={14} /> Pause</> : <><Play size={14} /> Play</>}
                </button>
             </div>
           )}
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-hidden relative bg-slate-200">
          {appState === AppState.IDLE && (
            <div className="h-full flex flex-col items-center justify-center text-slate-400">
               <FileText size={64} className="mb-4 opacity-30" />
               <p className="font-serif italic text-lg text-slate-500">Awaiting Process Narrative...</p>
            </div>
          )}

          {appState === AppState.VISUALIZING && analysisResult && (
             <SwimLane 
               data={analysisResult.processData} 
               activeStepIndex={activeStepIndex}
               onNodeClick={setSelectedStep}
               zoomLevel={zoomLevel}
             />
          )}
        </div>

        {/* Video Overlay */}
        {videoUrl && (
          <div className="absolute inset-0 bg-slate-900/90 z-50 flex items-center justify-center p-20">
            <div className="w-full max-w-5xl bg-black border border-slate-700 shadow-2xl relative">
               <button onClick={() => setVideoUrl(null)} className="absolute -top-10 right-0 text-white hover:text-red-400 z-10 font-bold uppercase text-xs tracking-widest">
                 Close Viewer [X]
               </button>
               <video src={videoUrl} controls autoPlay className="w-full h-auto" />
            </div>
          </div>
        )}
      </div>

      {/* Details Modal */}
      {selectedStep && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm" onClick={() => setSelectedStep(null)}>
           <div className="bg-white rounded-sm shadow-2xl w-[500px] overflow-hidden border-t-4 border-blue-900" onClick={e => e.stopPropagation()}>
              <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                <h3 className="font-bold text-slate-900 font-serif text-lg">Step #{selectedStep.sequence}</h3>
                <span className="text-xs uppercase font-bold text-slate-500 tracking-wider bg-slate-200 px-2 py-1 rounded-sm">{selectedStep.lane}</span>
              </div>
              
              <div className="p-6 space-y-6">
                 <div>
                   <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1 block">Procedure Description</label>
                   <p className="text-slate-800 text-sm leading-relaxed">{selectedStep.description}</p>
                 </div>

                 {/* Traceability */}
                 <div className="bg-slate-50 border border-slate-200 p-3 rounded">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1 block">Source Narrative</label>
                    <p className="text-xs text-slate-600 italic">"{selectedStep.sourceQuote || "Not available"}"</p>
                 </div>

                 {selectedStep.risk && (
                   <div className="bg-red-50 border-l-4 border-red-600 p-4">
                      <div className="flex items-center gap-2 text-red-800 font-bold text-sm mb-1 uppercase tracking-wide">
                        <span className="w-5 h-5 rounded-full bg-red-600 text-white flex items-center justify-center text-[10px]">PRP</span>
                        Process Risk Point {selectedStep.risk.id}
                      </div>
                      <p className="text-red-900 text-sm mt-2">{selectedStep.risk.description}</p>
                      <div className="mt-2 text-[10px] font-bold text-red-400 uppercase flex flex-col gap-1">
                          <span>Obj: {selectedStep.risk.cosoPrinciple}</span>
                          <span className="text-red-800">Comp: {selectedStep.risk.cosoComponent || 'N/A'}</span>
                      </div>
                   </div>
                 )}

                 {selectedStep.designGap && (
                    <div className="bg-orange-50 border border-dashed border-orange-500 p-3 flex items-center gap-2 text-orange-800 text-xs font-bold">
                        <AlertTriangle size={16} /> DESIGN GAP DETECTED: Risk exists without adequate Control.
                    </div>
                 )}

                 {selectedStep.control && (
                   <div className="bg-green-50 border-l-4 border-green-600 p-4">
                      <div className="flex items-center gap-2 text-green-800 font-bold text-sm mb-1 uppercase tracking-wide">
                         <span className="w-5 h-5 rounded-full bg-green-600 text-white flex items-center justify-center text-[10px]">AR</span>
                         Control Activity {selectedStep.control.id}
                      </div>
                      <p className="text-green-900 text-sm mt-2">{selectedStep.control.description}</p>
                      <div className="mt-2 text-[10px] font-bold text-green-600 uppercase">Type: {selectedStep.control.type}</div>
                   </div>
                 )}
                 
                 <div className="flex justify-between items-center pt-4 border-t border-slate-100">
                    <button 
                        onClick={() => verifyVendor("Vendor Name")}
                        className="text-xs text-slate-500 hover:text-blue-900 font-bold flex items-center gap-1 uppercase tracking-wider"
                    >
                        <Search size={12}/> Verify Entity
                    </button>
                    <button 
                        onClick={handleGenerateIcon}
                        className="text-xs bg-indigo-50 text-indigo-700 border border-indigo-100 px-3 py-1.5 rounded-sm font-bold hover:bg-indigo-100 uppercase tracking-wide"
                    >
                        Gen Icon
                    </button>
                 </div>
              </div>
           </div>
        </div>
      )}
    </div>
  );
};

export default App;