import { GoogleGenAI, Type } from "@google/genai";
import { ManuscriptBlock } from "../types";

// Define the response schema for strict JSON output
const correctionSchema = {
  type: Type.OBJECT,
  properties: {
    status: { 
      type: Type.STRING, 
      enum: ["accepted", "needs_correction"],
      description: "Whether the manuscript structure is acceptable for Scientific Reports."
    },
    reasoning: {
      type: Type.STRING,
      description: "A verbose explanation of why changes are needed or why it is accepted."
    },
    corrections: {
      type: Type.ARRAY,
      description: "List of modifications to apply to the blocks.",
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING, description: "The UUID of the block to modify." },
          targetSection: { 
            type: Type.STRING, 
            enum: ['abstract', 'introduction', 'results', 'discussion', 'methods', 'references', 'legends'],
            description: "The new section assignment."
          },
          content: { type: Type.STRING, description: "The revised content (optional)." },
          action: { 
            type: Type.STRING, 
            enum: ["update", "delete"],
            description: "The action to perform on this block."
          }
        },
        required: ["id", "action"]
      }
    }
  },
  required: ["status", "reasoning", "corrections"]
};

export interface ReviewResponse {
  status: "accepted" | "needs_correction";
  reasoning: string;
  corrections: Array<{
    id: string;
    targetSection?: string;
    content?: string;
    action: "update" | "delete";
  }>;
}

export const reviewManuscript = async (
  originalText: string, 
  blocks: ManuscriptBlock[]
): Promise<ReviewResponse> => {
  
  // Initialize Gemini Client inside the function to ensure process.env is read at runtime
  // and to avoid top-level crashes if the environment is not fully set up during module load.
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

  // Truncate original text if absurdly large, though Gemini 3 handles 1M tokens.
  // We'll trust the model's capacity.
  
  const prompt = `
    You are a Senior Editor for Nature Scientific Reports. 
    Your task is to convert a raw Patent document into a valid Scientific Reports manuscript structure.
    
    The patent has already been chunked into blocks. 
    You must review the current segmentation and propose corrections.
    
    Rules for Scientific Reports:
    1. Abstract must be < 200 words and summarize the invention's scientific impact.
    2. 'Detailed Description' usually maps to 'Methods' (implementation details) or 'Results' (performance data).
    3. 'Claims' are legal text and should generally be removed or summarized in 'Discussion'.
    4. 'Background' maps to 'Introduction'.
    5. Ensure the flow is logical: Intro -> Results -> Discussion -> Methods.
    
    Context:
    --- START ORIGINAL PATENT TEXT ---
    ${originalText.substring(0, 50000)}... (truncated for brevity if needed)
    --- END ORIGINAL PATENT TEXT ---
    
    Current Blocks JSON:
    ${JSON.stringify(blocks.map(b => ({ id: b.id, header: b.originalHeader, section: b.targetSection, contentPreview: b.content.substring(0, 200) })))}
    
    Analyze the blocks. If a block is misclassified, or contains content that should be rewritten/condensed, provide a correction.
    If the content is mostly legalese, mark it for deletion or move to a better section.
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: correctionSchema,
        systemInstruction: "You are a precise and strict scientific editor."
      }
    });

    const result = JSON.parse(response.text || "{}");
    return result as ReviewResponse;
  } catch (e) {
    console.error("Gemini Review Failed", e);
    // Return a fallback so the app doesn't crash
    return {
      status: "accepted",
      reasoning: "AI Service failed to respond. Manual review recommended.",
      corrections: []
    };
  }
};