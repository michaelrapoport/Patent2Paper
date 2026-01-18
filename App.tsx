import React, { useState, useRef, useEffect } from "react";
import { marked } from "marked";
import { parsePatent } from "./lib/parser";
import { generateDocx } from "./lib/docxGenerator";
import { reviewManuscript, ReviewResponse } from "./lib/aiService";
import { ManuscriptBlock, Metadata, SECTION_OPTIONS, SciRepSectionType, Figure } from "./types";

const App = () => {
  const [blocks, setBlocks] = useState<ManuscriptBlock[]>([]);
  const [meta, setMeta] = useState<Metadata>({ title: "", authors: "", affiliations: "" });
  const [originalText, setOriginalText] = useState<string>("");
  
  // UI State
  const [isProcessing, setIsProcessing] = useState(false);
  const [isParsing, setIsParsing] = useState(false); // New state for parsing
  const [fileName, setFileName] = useState<string | null>(null);
  const [selectedImage, setSelectedImage] = useState<Figure | null>(null); // For modal
  
  // AI Refine State
  const [isRefining, setIsRefining] = useState(false);
  const [refineStatus, setRefineStatus] = useState<string>("");
  const [progress, setProgress] = useState(0);
  const [aiLogs, setAiLogs] = useState<string[]>([]);

  // Refs
  const progressInterval = useRef<number | null>(null);

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setIsParsing(true);
    
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const content = ev.target?.result as string;
      setOriginalText(content);
      
      try {
          // Parse is now async due to image rasterization
          const newBlocks = await parsePatent(content);
          setBlocks(newBlocks);
          setAiLogs([]);
      } catch (err) {
          console.error("Parsing error", err);
          alert("Error parsing document images.");
      } finally {
          setIsParsing(false);
      }
    };
    reader.readAsText(file);
  };

  const saveDocument = (blob: Blob, fileName: string) => {
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  };

  const handleExport = async () => {
    setIsProcessing(true);
    try {
      const blob = await generateDocx(meta, blocks);
      saveDocument(blob, "ScientificReports_Submission.docx");
    } catch (error) {
      console.error("Export failed", error);
      alert("Failed to generate DOCX. Please check console.");
    } finally {
      setIsProcessing(false);
    }
  };

  const startProgress = () => {
    setProgress(0);
    if (progressInterval.current) clearInterval(progressInterval.current);
    progressInterval.current = window.setInterval(() => {
      setProgress(prev => {
        if (prev >= 95) return prev;
        return prev + 1;
      });
    }, 500);
  };

  const stopProgress = () => {
    setProgress(100);
    if (progressInterval.current) {
        clearInterval(progressInterval.current);
        progressInterval.current = null;
    }
  };

  const addLog = (msg: string) => {
    setAiLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] ${msg}`]);
    setRefineStatus(msg);
  };

  const handleAutoRefine = async () => {
    if (blocks.length === 0) return;
    
    setIsRefining(true);
    setAiLogs([]);
    addLog("Starting automated review loop...");
    
    let loopCount = 0;
    const MAX_LOOPS = 4;
    let currentBlocks = [...blocks];
    let isAccepted = false;

    try {
        while (!isAccepted && loopCount < MAX_LOOPS) {
            loopCount++;
            addLog(`Iteration ${loopCount}/${MAX_LOOPS}: Consulting Gemini 3 Flash...`);
            
            startProgress();
            
            // Call AI
            const response: ReviewResponse = await reviewManuscript(originalText, currentBlocks);
            
            stopProgress();

            if (response.status === "accepted") {
                addLog("AI approved the manuscript structure.");
                addLog(`Final Verdict: ${response.reasoning}`);
                isAccepted = true;
                break;
            } else {
                addLog(`Critique: ${response.reasoning}`);
                addLog(`Applying ${response.corrections.length} corrections...`);
                
                // Apply corrections
                const newBlocks = [...currentBlocks];
                let changesMade = 0;

                response.corrections.forEach(correction => {
                    const index = newBlocks.findIndex(b => b.id === correction.id);
                    if (index !== -1) {
                        if (correction.action === "delete") {
                            newBlocks.splice(index, 1);
                            changesMade++;
                        } else if (correction.action === "update") {
                            const b = newBlocks[index];
                            newBlocks[index] = {
                                ...b,
                                targetSection: (correction.targetSection as SciRepSectionType) || b.targetSection,
                                content: correction.content || b.content
                            };
                            changesMade++;
                        }
                    }
                });

                if (changesMade === 0) {
                    addLog("No valid changes could be applied. Stopping loop.");
                    break;
                }

                currentBlocks = newBlocks;
                setBlocks(currentBlocks); // Update UI immediately to show progress
                
                await new Promise(r => setTimeout(r, 1000));
            }
        }
    } catch (e) {
        addLog("Error during refinement process.");
        console.error(e);
    } finally {
        setIsRefining(false);
        stopProgress();
    }
  };

  const updateBlockSection = (id: string, newSection: any) => {
    setBlocks(prev => prev.map(b => b.id === id ? { ...b, targetSection: newSection } : b));
  };

  const deleteBlock = (id: string) => {
    setBlocks(prev => prev.filter(b => b.id !== id));
  };

  const getRenderedContent = (content: string) => {
    if (fileName && fileName.toLowerCase().endsWith(".md")) {
        return marked.parse(content) as string;
    }
    const clean = content
        .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
        .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "");
    return clean;
  };

  return (
    <div className="flex flex-col h-full bg-slate-50 relative">
      
      {/* Image Modal */}
      {selectedImage && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-8" onClick={() => setSelectedImage(null)}>
              <div className="bg-white rounded-lg p-2 max-w-4xl max-h-full overflow-auto relative" onClick={e => e.stopPropagation()}>
                  <button onClick={() => setSelectedImage(null)} className="absolute top-4 right-4 text-gray-500 hover:text-black">
                      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                  </button>
                  <img src={selectedImage.src} alt="Full preview" className="max-w-full max-h-[80vh] object-contain" />
                  <p className="text-center mt-2 text-sm text-gray-600">{selectedImage.caption}</p>
              </div>
          </div>
      )}

      {/* AI Processing Overlay */}
      {isRefining && (
        <div className="absolute inset-0 bg-white/90 z-50 flex flex-col items-center justify-center p-8 backdrop-blur-sm">
            <div className="w-full max-w-2xl bg-white shadow-2xl rounded-2xl border border-slate-200 p-8">
                <div className="flex items-center gap-4 mb-6">
                    <div className="relative">
                        <div className="w-12 h-12 bg-gradient-to-tr from-blue-500 to-purple-600 rounded-full animate-pulse flex items-center justify-center text-white text-xl">✨</div>
                    </div>
                    <div>
                        <h2 className="text-2xl font-bold text-slate-800">Gemini Editor is working</h2>
                        <p className="text-slate-500">{refineStatus}</p>
                    </div>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-4 mb-6 overflow-hidden">
                    <div 
                        className="bg-gradient-to-r from-blue-500 to-purple-600 h-full rounded-full transition-all duration-500 ease-out animate-stripe"
                        style={{ width: `${progress}%` }}
                    ></div>
                </div>
                <div className="bg-slate-900 rounded-lg p-4 h-48 overflow-y-auto font-mono text-xs text-green-400 shadow-inner custom-scrollbar">
                    {aiLogs.map((log, i) => (
                        <div key={i} className="mb-1">{log}</div>
                    ))}
                    <div className="animate-pulse">_</div>
                </div>
            </div>
        </div>
      )}

      {/* Parsing Overlay */}
      {isParsing && (
        <div className="absolute inset-0 bg-slate-900/50 z-50 flex items-center justify-center backdrop-blur-sm">
             <div className="bg-white p-6 rounded-xl shadow-xl flex flex-col items-center">
                 <div className="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mb-4"></div>
                 <h3 className="font-bold text-lg text-slate-800">Parsing Document</h3>
                 <p className="text-sm text-slate-500">Extracting text, SVGs, and charts...</p>
             </div>
        </div>
      )}

      {/* Header */}
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between shadow-sm z-10">
        <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center text-white font-bold">P</div>
            <h1 className="text-xl font-bold text-slate-800 tracking-tight">Patent2SciRep <span className="text-xs font-normal text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full ml-2">Polaritronics Ed.</span></h1>
        </div>
        <div className="flex gap-4">
            <label className={`cursor-pointer bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2 rounded-lg font-medium transition-colors text-sm flex items-center gap-2 ${isRefining || isParsing ? 'opacity-50 pointer-events-none' : ''}`}>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"></path></svg>
                {fileName ? "Change File" : "Upload HTML/MD"}
                <input type="file" onChange={handleUpload} className="hidden" accept=".html,.md,.txt" disabled={isRefining || isParsing} />
            </label>
            
            <button 
                onClick={handleAutoRefine}
                disabled={blocks.length === 0 || isRefining || isParsing}
                className="bg-purple-600 hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-6 py-2 rounded-lg font-medium transition-all shadow-md hover:shadow-lg text-sm flex items-center gap-2"
            >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z"></path></svg>
                Auto-Refine
            </button>

            <button 
                onClick={handleExport} 
                disabled={blocks.length === 0 || isProcessing || isRefining || isParsing}
                className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-6 py-2 rounded-lg font-medium transition-all shadow-md hover:shadow-lg text-sm flex items-center gap-2"
            >
                {isProcessing ? (
                    <span className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full"></span>
                ) : (
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>
                )}
                Export .DOCX
            </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-hidden flex">
        
        {/* Left Panel */}
        <aside className="w-80 bg-white border-r border-slate-200 overflow-y-auto p-6 flex flex-col gap-6 flex-shrink-0">
            <div>
                <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-4">Manuscript Metadata</h3>
                <div className="space-y-4">
                    <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Title</label>
                        <textarea 
                            className="w-full border border-slate-300 rounded-md p-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all" 
                            rows={3}
                            placeholder="Enter manuscript title..." 
                            value={meta.title}
                            onChange={e => setMeta({...meta, title: e.target.value})} 
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Authors</label>
                        <input 
                            className="w-full border border-slate-300 rounded-md p-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all" 
                            placeholder="e.g. John Doe, Jane Smith" 
                            value={meta.authors}
                            onChange={e => setMeta({...meta, authors: e.target.value})} 
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Affiliations</label>
                        <textarea 
                            className="w-full border border-slate-300 rounded-md p-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all" 
                            rows={3}
                            placeholder="Institutional affiliations..." 
                            value={meta.affiliations}
                            onChange={e => setMeta({...meta, affiliations: e.target.value})} 
                        />
                    </div>
                </div>
            </div>

            <div className="bg-blue-50 p-4 rounded-lg border border-blue-100">
                <h4 className="text-blue-800 font-semibold text-xs uppercase mb-2">Instructions</h4>
                <ul className="text-xs text-blue-700 space-y-2 list-disc pl-4">
                    <li>Upload your patent file (.html or .md).</li>
                    <li>The system extracts text, SVGs, and Images.</li>
                    <li><b>New:</b> Extracted diagrams appear as thumbnails on the left of each section. Click to zoom.</li>
                    <li>Click "Auto-Refine" to let Gemini optimize the structure.</li>
                    <li><b>Math Support:</b> Text inside <code>$x$</code> is automatically converted to editable Word equations.</li>
                </ul>
            </div>
             {aiLogs.length > 0 && !isRefining && (
                <div className="bg-slate-100 p-4 rounded-lg border border-slate-200">
                    <h4 className="text-slate-600 font-semibold text-xs uppercase mb-2">Last AI Review Log</h4>
                    <div className="text-xs text-slate-500 font-mono h-32 overflow-y-auto">
                        {aiLogs.map((log, i) => (
                            <div key={i} className="mb-1 truncate">{log}</div>
                        ))}
                    </div>
                </div>
            )}
        </aside>

        {/* Right Panel: Content Blocks Editor with Image Gutter */}
        <section className="flex-1 overflow-y-auto bg-slate-50 p-8">
            <div className="max-w-5xl mx-auto">
                <div className="flex items-center justify-between mb-6">
                    <h2 className="text-xl font-bold text-slate-800">Manuscript Sections</h2>
                    <div className="text-sm text-slate-500">{blocks.length} text blocks detected</div>
                </div>

                {blocks.length === 0 ? (
                    <div className="border-2 border-dashed border-slate-300 rounded-xl p-12 text-center bg-white">
                        <svg className="w-12 h-12 text-slate-300 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 13h6m-3-3v6m5 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>
                        <h3 className="text-lg font-medium text-slate-900">No content loaded</h3>
                        <p className="text-slate-500 mt-1">Upload a patent file to begin parsing.</p>
                    </div>
                ) : (
                    <div className="space-y-8">
                        {blocks.map((block) => (
                            <div key={block.id} className="flex gap-4 group/row">
                                {/* Thumbnail Gutter */}
                                <div className="w-24 flex-shrink-0 flex flex-col items-end gap-2 pt-12 relative">
                                    {block.figures && block.figures.map((fig) => (
                                        <div key={fig.id} className="relative group cursor-zoom-in" onClick={() => setSelectedImage(fig)}>
                                            <div className="w-20 h-20 bg-white border border-slate-200 shadow-sm rounded-lg overflow-hidden flex items-center justify-center relative z-10 transition-transform hover:scale-105">
                                                <img src={fig.src} alt="Thumbnail" className="max-w-full max-h-full object-contain p-1" />
                                            </div>
                                            {/* Connector Line */}
                                            <div className="absolute right-[-16px] top-10 w-4 h-[2px] bg-blue-300 hidden group-hover:block z-0"></div>
                                            <div className="absolute right-[-20px] top-[37px] w-2 h-2 rounded-full bg-blue-500 hidden group-hover:block z-0"></div>
                                        </div>
                                    ))}
                                    {/* Vertical line connector context if needed, purely visual */}
                                    {block.figures.length > 0 && (
                                        <div className="absolute right-[-17px] top-12 bottom-0 w-[2px] bg-slate-200/50 h-full"></div>
                                    )}
                                </div>

                                {/* Main Text Block */}
                                <div className="flex-1 bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden transition-all hover:shadow-md">
                                    <div className="bg-slate-50 px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                                        <div className="flex items-center gap-3">
                                            <span className="text-xs font-mono font-bold text-slate-500 bg-slate-200 px-2 py-1 rounded">
                                                ORIGINAL: {block.originalHeader}
                                            </span>
                                            <select 
                                                value={block.targetSection}
                                                onChange={(e) => updateBlockSection(block.id, e.target.value)}
                                                className="bg-white border border-slate-300 text-slate-700 text-xs rounded-md focus:ring-blue-500 focus:border-blue-500 block p-1.5"
                                            >
                                                {SECTION_OPTIONS.map(opt => (
                                                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <button 
                                            onClick={() => deleteBlock(block.id)}
                                            className="text-slate-400 hover:text-red-500 transition-colors p-1"
                                            title="Remove block"
                                        >
                                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                                        </button>
                                    </div>
                                    <div className="p-4">
                                        <div 
                                            className="text-sm text-slate-600 leading-relaxed max-h-96 overflow-y-auto custom-scrollbar prose prose-sm prose-slate max-w-none [&>*:first-child]:mt-0"
                                            dangerouslySetInnerHTML={{ __html: getRenderedContent(block.content) }}
                                        />
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </section>
      </main>
    </div>
  );
};

export default App;