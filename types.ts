export interface ProcessStep {
  id: string;
  sequence: number;
  lane: string; // The actor/role
  description: string;
  type: 'action' | 'decision' | 'document' | 'system';
  sourceQuote?: string; // The exact text from narrative
  designGap?: boolean; // Risk exists but control is missing/weak
  risk?: {
    id: string; // e.g., "1", "2" for PRP 1
    severity: 'high' | 'medium' | 'low';
    description: string;
    cosoPrinciple?: string; // e.g., "Principle 10: Control Activities"
    cosoComponent?: string; // e.g., "Control Activities"
  };
  control?: {
    id: string; // e.g., "1", "2" for AR 1
    effectiveness: 'strong' | 'weak' | 'missing';
    description: string;
    type: 'preventative' | 'detective';
  };
  iconPrompt?: string; 
}

export interface SwimLaneData {
  lanes: string[];
  steps: ProcessStep[];
  title: string;
}

export interface AnalysisResult {
  processData: SwimLaneData;
  executiveSummary: {
    topFindings: string[];
    overallRiskScore: number;
    auditOpinion: string;
    cosoEvaluation: string;
  };
}

export interface ChatMessage {
  role: 'user' | 'model';
  text: string;
  timestamp: Date;
}

export enum AppState {
  IDLE,
  ANALYZING,
  VISUALIZING,
  GENERATING_VIDEO,
  ERROR
}