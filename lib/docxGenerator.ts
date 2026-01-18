import { Document, Packer, Paragraph, TextRun, HeadingLevel, Math, MathRun, ImageRun } from "docx";
import { ManuscriptBlock, Metadata, SciRepSectionType } from "../types";

// Helper to convert Base64 Data URI to Uint8Array (ArrayBuffer)
const base64ToUint8Array = (base64DataURI: string): Uint8Array => {
    try {
        const base64 = base64DataURI.split(',')[1];
        const binaryString = atob(base64);
        const len = binaryString.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
            bytes[i] = binaryString.charCodeAt(i);
        }
        return bytes;
    } catch (e) {
        console.error("Failed to convert base64 image", e);
        return new Uint8Array(0);
    }
};

export const generateDocx = async (metadata: Metadata, blocks: ManuscriptBlock[]): Promise<Blob> => {
  
  const children: any[] = [];

  // 1. Title Page
  children.push(
    new Paragraph({ 
        text: metadata.title || "Untitled Manuscript", 
        heading: HeadingLevel.TITLE,
        spacing: { after: 300 } 
    }),
    new Paragraph({ 
        text: metadata.authors || "Author Name(s)",
        spacing: { after: 100 }
    }),
    new Paragraph({ 
        text: metadata.affiliations || "Affiliations",
        spacing: { after: 400 } 
    })
  );

  // 2. Process Blocks
  const order: SciRepSectionType[] = ['abstract', 'introduction', 'results', 'discussion', 'methods', 'references', 'legends'];
  
  for (const section of order) {
    const sectionBlocks = blocks.filter(b => b.targetSection === section);
    if (sectionBlocks.length === 0) continue;

    // Add Section Header
    children.push(new Paragraph({ 
      text: section.charAt(0).toUpperCase() + section.slice(1), 
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 400, after: 200 }
    }));

    for (const block of sectionBlocks) {
      // 2a. Insert Text and Math
      const parts = block.content.split(/(\$[^$]+\$)/g);
      const paragraphChildren: (TextRun | Math)[] = [];

      parts.forEach(part => {
        if (part.startsWith("$") && part.endsWith("$")) {
          const latex = part.slice(1, -1); 
          paragraphChildren.push(
            new Math({
                children: [
                    new MathRun(latex)
                ]
            })
          );
        } else {
            // Strip HTML tags for clean DOCX text, or keep basic formatting?
            // For now, we strip tags to ensure 'docx' doesn't break on raw HTML string.
            // A robust solution would parse HTML to docx objects.
            // We'll do a simple regex strip for the DOCX output specifically.
            const cleanText = part.replace(/<[^>]*>/g, ''); 
            if (cleanText.trim() !== "") {
                paragraphChildren.push(new TextRun(cleanText));
            }
        }
      });

      children.push(new Paragraph({ 
          children: paragraphChildren, 
          spacing: { line: 360 } 
      }));

      // 2b. Insert Extracted Figures (Thumbnails -> Real Images in Doc)
      if (block.figures && block.figures.length > 0) {
          for (const fig of block.figures) {
              const imgBuffer = base64ToUint8Array(fig.src);
              if (imgBuffer.length > 0) {
                  children.push(
                      new Paragraph({
                          children: [
                              new ImageRun({
                                  data: imgBuffer,
                                  transformation: {
                                      width: 400, // Standardize width in doc
                                      height: (400 / fig.width) * fig.height // Maintain aspect ratio
                                  },
                                  type: "png"
                              }),
                              new TextRun({
                                  text: `\nFigure: ${fig.caption || 'Extracted Diagram'}`,
                                  italics: true,
                                  size: 20 // 10pt
                              })
                          ],
                          spacing: { before: 200, after: 200 }
                      })
                  );
              }
          }
      }
    }
  }

  const doc = new Document({
    sections: [{
      properties: {},
      children: children,
    }],
  });

  return await Packer.toBlob(doc);
};