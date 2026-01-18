import { ManuscriptBlock, SciRepSectionType, Figure } from "../types";

/**
 * Converts an SVG element or Image source to a PNG Base64 string.
 * Renders into a virtual canvas.
 */
const rasterizeImage = async (source: string, type: 'svg' | 'img'): Promise<{ data: string, width: number, height: number } | null> => {
    return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = "Anonymous"; // Attempt to handle CORS if external

        if (type === 'svg') {
            const svg64 = btoa(unescape(encodeURIComponent(source)));
            img.src = `data:image/svg+xml;base64,${svg64}`;
        } else {
            img.src = source;
        }

        img.onload = () => {
            const canvas = document.createElement('canvas');
            // scale up for better resolution in docx
            const scale = 2; 
            canvas.width = img.width * scale;
            canvas.height = img.height * scale;
            
            const ctx = canvas.getContext('2d');
            if (!ctx) {
                resolve(null);
                return;
            }
            
            // White background for transparency
            ctx.fillStyle = "#FFFFFF";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            
            try {
                const png = canvas.toDataURL('image/png');
                resolve({ data: png, width: img.width, height: img.height });
            } catch (e) {
                console.warn("Canvas taint or error", e);
                resolve(null);
            }
        };

        img.onerror = (e) => {
            console.warn("Failed to load image for rasterization", e);
            resolve(null);
        };
    });
};

/**
 * Parses a block of HTML text to extract SVGs and Images.
 * Returns cleaned HTML and an array of Figure objects.
 */
const extractFigures = async (htmlContent: string): Promise<{ cleaned: string, figures: Figure[] }> => {
    const parser = new DOMParser();
    const doc = parser.parseFromString(htmlContent, 'text/html');
    const figures: Figure[] = [];
    
    // 1. Handle SVGs
    const svgs = Array.from(doc.querySelectorAll('svg'));
    for (const svg of svgs) {
        // Ensure dimensions
        if (!svg.getAttribute('width')) svg.setAttribute('width', '500');
        if (!svg.getAttribute('height')) svg.setAttribute('height', '500');
        
        const serializer = new XMLSerializer();
        const svgString = serializer.serializeToString(svg);
        
        const result = await rasterizeImage(svgString, 'svg');
        if (result) {
            figures.push({
                id: crypto.randomUUID(),
                src: result.data,
                width: result.width,
                height: result.height,
                caption: "Extracted Diagram"
            });
        }
        svg.remove(); // Remove from text flow
    }

    // 2. Handle Imgs
    const imgs = Array.from(doc.querySelectorAll('img'));
    for (const img of imgs) {
        if (img.src) {
            const result = await rasterizeImage(img.src, 'img');
            if (result) {
                figures.push({
                    id: crypto.randomUUID(),
                    src: result.data,
                    width: result.width,
                    height: result.height,
                    caption: img.alt || "Extracted Image"
                });
            }
            img.remove();
        }
    }

    return {
        cleaned: doc.body.innerHTML,
        figures
    };
};

/**
 * Main Parser Function
 */
export const parsePatent = async (text: string): Promise<ManuscriptBlock[]> => {
  const blocks: ManuscriptBlock[] = [];
  
  // Regex for common patent headers
  const headerRegex = /(?:DETAILED DESCRIPTION|BACKGROUND|SUMMARY OF THE INVENTION|SUMMARY|CLAIMS|ABSTRACT|FIELD OF THE INVENTION|BRIEF DESCRIPTION OF THE DRAWINGS)/gi;
  
  const matches = [...text.matchAll(headerRegex)];
  
  if (matches.length === 0) {
      const { cleaned, figures } = await extractFigures(text);
      blocks.push({
          id: crypto.randomUUID(),
          originalHeader: "Unknown Section",
          content: cleaned,
          figures,
          targetSection: 'results'
      });
      return blocks;
  }

  for (let i = 0; i < matches.length; i++) {
      const currentMatch = matches[i];
      const header = currentMatch[0];
      const startIndex = currentMatch.index! + header.length;
      const endIndex = matches[i+1] ? matches[i+1].index! : text.length;
      
      const rawContent = text.slice(startIndex, endIndex).trim();
      
      if (!rawContent) continue;

      let target: SciRepSectionType = 'results';
      const h = header.toUpperCase();

      if (h.includes("BACKGROUND") || h.includes("FIELD")) target = 'introduction';
      else if (h.includes("SUMMARY")) target = 'introduction';
      else if (h.includes("ABSTRACT")) target = 'abstract';
      else if (h.includes("CLAIMS")) target = 'discussion';
      else if (h.includes("DETAILED DESCRIPTION")) target = 'methods'; 
      else if (h.includes("DRAWINGS")) target = 'legends';

      // Extract images and clean text
      const { cleaned, figures } = await extractFigures(rawContent);

      blocks.push({
        id: crypto.randomUUID(),
        originalHeader: header,
        content: cleaned,
        figures: figures,
        targetSection: target
      });
  }

  return blocks;
};