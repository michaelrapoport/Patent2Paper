import temml from "temml";

/**
 * Detects if a string contains LaTeX delimiters ($...$ or $$...$$)
 */
export const containsMath = (text: string): boolean => {
  return /\$([^$]+)\$/.test(text);
};

/**
 * Converts LaTeX string to MathML string.
 * This is required because 'docx' needs specific XML structures to create editable equations.
 * We use Temml to generate the MathML XML.
 */
export const latexToMathML = (latex: string): string => {
  try {
    // renderToString returns a MathML string
    const mathml = temml.renderToString(latex, { 
      xml: true,           // Output XML for Word compatibility
      displayMode: false   // Inline by default
    });
    return mathml;
  } catch (e) {
    console.error("Math conversion failed", e);
    return "";
  }
};