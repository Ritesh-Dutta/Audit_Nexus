import { GoogleGenAI, Type, Modality } from "@google/genai";
import { AnalysisResult, SwimLaneData } from "../types";

// Helper to ensure we have an API key or prompt user
const getClient = async (requirePaidKey: boolean = false) => {
  if (requirePaidKey) {
    if (window.aistudio && window.aistudio.hasSelectedApiKey) {
      const hasKey = await window.aistudio.hasSelectedApiKey();
      if (!hasKey && window.aistudio.openSelectKey) {
        await window.aistudio.openSelectKey();
      }
    }
  }
  return new GoogleGenAI({ apiKey: process.env.API_KEY });
};

// 1. Analyze Process Text (COSO Framework Applied)
export const analyzeProcessText = async (text: string): Promise<AnalysisResult> => {
  const ai = await getClient();
  
  const schema = {
    type: Type.OBJECT,
    properties: {
      processData: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          lanes: { type: Type.ARRAY, items: { type: Type.STRING } },
          steps: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                sequence: { type: Type.INTEGER },
                lane: { type: Type.STRING },
                description: { type: Type.STRING },
                sourceQuote: { type: Type.STRING, description: "The exact sentence from the input text used to derive this step." },
                designGap: { type: Type.BOOLEAN, description: "True if a high/medium risk exists without an effective control." },
                type: { type: Type.STRING, enum: ['action', 'decision', 'document', 'system'] },
                risk: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING, description: "The risk number, e.g. '1', '2'" },
                    severity: { type: Type.STRING, enum: ['high', 'medium', 'low'] },
                    description: { type: Type.STRING },
                    cosoPrinciple: { type: Type.STRING },
                    cosoComponent: { type: Type.STRING, enum: ['Control Environment', 'Risk Assessment', 'Control Activities', 'Information & Communication', 'Monitoring Activities'] }
                  },
                  nullable: true
                },
                control: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING, description: "The control number, e.g. '1', '2'" },
                    effectiveness: { type: Type.STRING, enum: ['strong', 'weak', 'missing'] },
                    description: { type: Type.STRING },
                    type: { type: Type.STRING, enum: ['preventative', 'detective'] }
                  },
                  nullable: true
                },
                iconPrompt: { type: Type.STRING }
              }
            }
          }
        }
      },
      executiveSummary: {
        type: Type.OBJECT,
        properties: {
          topFindings: { type: Type.ARRAY, items: { type: Type.STRING } },
          overallRiskScore: { type: Type.INTEGER, description: "1-100 score" },
          auditOpinion: { type: Type.STRING },
          cosoEvaluation: { type: Type.STRING, description: "Summary of COSO component adherence"}
        }
      }
    }
  };

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: text,
    config: {
      systemInstruction: `Act as a Senior Internal Auditor. Analyze the provided business process narrative using the COSO Internal Control - Integrated Framework.
    
    1. **Identify Process Steps**: Break down the text into sequential flowchart steps.
    2. **Map to Swimlanes**: Assign each step to a specific Role/Department.
    3. **Traceability**: For EVERY step, extract the *exact quote* from the text that served as the source.
    4. **Identify Risks (PRP)**: For each step, determine if there is a specific Process Risk Point (PRP). Assign COSO Component (e.g., Control Activities).
    5. **Identify Controls (AR)**: For each step, identify existing Control Activities (AR).
    6. **Design Gaps**: Mark 'designGap' as true if a significant risk is present but no effective control exists in the text.`,
      responseMimeType: "application/json",
      responseSchema: schema
    }
  });

  const textResponse = response.text || "{}";
  let jsonString = textResponse.replace(/```json/g, '').replace(/```/g, '').trim();
  
  // Robust JSON extraction
  const firstBrace = jsonString.indexOf('{');
  const lastBrace = jsonString.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1) {
    jsonString = jsonString.substring(firstBrace, lastBrace + 1);
  }

  let parsed: any = {};
  try {
    parsed = JSON.parse(jsonString);
  } catch (e) {
    console.error("JSON Parse Failed", e);
    parsed = {
        processData: { title: "Analysis Error", lanes: [], steps: [] },
        executiveSummary: { topFindings: ["Error parsing analysis results."], overallRiskScore: 0, auditOpinion: "Error", cosoEvaluation: "" }
    };
  }

  // Ensure arrays are present
  if (!parsed.processData) parsed.processData = {};
  if (!Array.isArray(parsed.processData.lanes)) parsed.processData.lanes = [];
  if (!Array.isArray(parsed.processData.steps)) parsed.processData.steps = [];
  if (!parsed.processData.title) parsed.processData.title = "Process Workflow";

  if (!parsed.executiveSummary) parsed.executiveSummary = {};
  if (!Array.isArray(parsed.executiveSummary.topFindings)) parsed.executiveSummary.topFindings = [];
  if (typeof parsed.executiveSummary.overallRiskScore !== 'number') parsed.executiveSummary.overallRiskScore = 0;
  if (!parsed.executiveSummary.auditOpinion) parsed.executiveSummary.auditOpinion = "Pending";

  return parsed as AnalysisResult;
};

// 2. Chat Q&A (Optimized for latency with Gemini 2.5 Flash Lite)
export const chatAboutProcess = async (history: {role: string, parts: {text: string}[]}[], question: string, processContext: string) => {
  const ai = await getClient();
  const chat = ai.chats.create({
    model: 'gemini-2.5-flash-lite',
    history: [
      {
        role: 'user',
        parts: [{ text: `You are a COSO Audit Expert. Here is the process data: ${processContext}. Answer questions specifically referencing PRP (Risk) and AR (Control) numbers. Be concise.` }]
      },
      {
        role: 'model',
        parts: [{ text: "Understood. I will use the COSO framework to discuss PRPs and ARs." }]
      },
      ...history
    ]
  });

  const response = await chat.sendMessage({ message: question });
  return response.text;
};

// 3. Generate Icon/Image (Gemini 2.5 Flash Image)
export const generateStepIcon = async (prompt: string): Promise<string | null> => {
  const ai = await getClient();
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: `Generate a simple, flat-design icon for a business process step: ${prompt}. White background, minimalist vector style.`,
    });
    
    // Extract image
    for (const part of response.candidates?.[0]?.content?.parts || []) {
       if (part.inlineData) {
         return `data:image/png;base64,${part.inlineData.data}`;
       }
    }
    return null;
  } catch (e) {
    console.error("Image gen failed", e);
    return null;
  }
};

// 4. Generate Explainer Video (Veo)
export const generateVeoVideo = async (summary: string): Promise<string | null> => {
  try {
    // Veo requires paid key
    const ai = await getClient(true); 

    let operation = await ai.models.generateVideos({
      model: 'veo-3.1-fast-generate-preview',
      prompt: `A professional corporate motion graphic video visualizing this business concept: ${summary}. Clean, abstract geometric shapes moving in a flow. Blue and white color scheme. High quality, 1080p.`,
      config: {
        numberOfVideos: 1,
        resolution: '1080p',
        aspectRatio: '16:9'
      }
    });

    while (!operation.done) {
      await new Promise(resolve => setTimeout(resolve, 1000)); 
      operation = await ai.operations.getVideosOperation({operation: operation});
    }

    const videoUri = operation.response?.generatedVideos?.[0]?.video?.uri;
    if (videoUri) {
      return `${videoUri}&key=${process.env.API_KEY}`;
    }
    return null;
  } catch (e) {
    console.error("Veo generation failed", e);
    throw e;
  }
};

// 5. Generate Audio Summary (TTS)
export const generateAudioSummary = async (text: string): Promise<ArrayBuffer | null> => {
  const ai = await getClient();
  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-preview-tts",
      contents: { parts: [{ text: text }] },
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Kore' },
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (base64Audio) {
        const binaryString = atob(base64Audio);
        const len = binaryString.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
            bytes[i] = binaryString.charCodeAt(i);
        }
        return bytes.buffer;
    }
    return null;
  } catch (e) {
    console.error("TTS failed", e);
    return null;
  }
};

// 6. Vendor Verification (Search Grounding)
export const verifyVendor = async (vendorName: string) => {
    const ai = await getClient();
    const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: `Is "${vendorName}" a real company? What is their reputation?`,
        config: {
            tools: [{ googleSearch: {} }]
        }
    });
    
    return {
        text: response.text,
        chunks: response.candidates?.[0]?.groundingMetadata?.groundingChunks || []
    }
}