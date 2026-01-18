export type SciRepSectionType = 
  | 'title' 
  | 'abstract' 
  | 'introduction' 
  | 'results' 
  | 'discussion' 
  | 'methods' 
  | 'references' 
  | 'legends';

export interface Figure {
  id: string;
  src: string; // Base64 PNG Data URI
  width: number;
  height: number;
  caption?: string;
}

export interface ManuscriptBlock {
  id: string;
  originalHeader: string;
  content: string; // HTML content with figures removed
  figures: Figure[];
  targetSection: SciRepSectionType;
}

export interface Metadata {
  title: string;
  authors: string;
  affiliations: string;
}

export const SECTION_OPTIONS: { value: SciRepSectionType; label: string }[] = [
  { value: 'abstract', label: 'Abstract (max 200 words)' },
  { value: 'introduction', label: 'Introduction' },
  { value: 'results', label: 'Results' },
  { value: 'discussion', label: 'Discussion' },
  { value: 'methods', label: 'Methods' },
  { value: 'references', label: 'References' },
  { value: 'legends', label: 'Figure Legends' },
];