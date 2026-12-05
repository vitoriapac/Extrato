export interface ExamWeightPreset {
  id: string;
  title: string;
  totalQuestions: number;
  totalPoints: number;
  scoringNote: string | null;
  distribution: {
    name: string;
    questions: number;
    questionWeight: number;
    points: number;
  }[];
}
