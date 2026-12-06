import type { ToolPageSlug } from '../../domain/tools/tool-slugs.js';
import { CebraspeScoreTool } from './CebraspeScoreTool.js';
import { ErrorNotebookSheetTool } from './ErrorNotebookSheetTool.js';
import { ExamWeightCalculatorTool } from './ExamWeightCalculatorTool.js';
import { HoursUntilExamTool } from './HoursUntilExamTool.js';
import { PlanDiagnosticTool } from './PlanDiagnosticTool.js';
import { QuestionGoalTool } from './QuestionGoalTool.js';
import { SpacedRepetitionSimulatorTool } from './SpacedRepetitionSimulatorTool.js';
import { StudyCycleGeneratorTool } from './StudyCycleGeneratorTool.js';
import type { ExamWeightPreset } from './tool-types.js';

export interface FreeToolAppProps {
  slug: ToolPageSlug;
  examPresets?: ExamWeightPreset[];
}

export function FreeToolApp({ slug, examPresets = [] }: FreeToolAppProps) {
  switch (slug) {
    case 'horas-ate-a-prova':
      return <HoursUntilExamTool />;
    case 'ciclo-de-estudos':
      return <StudyCycleGeneratorTool examPresets={examPresets} />;
    case 'nota-liquida-cebraspe':
      return <CebraspeScoreTool />;
    case 'calculadora-peso-edital':
      return <ExamWeightCalculatorTool examPresets={examPresets} />;
    case 'meta-questoes-concurso':
      return <QuestionGoalTool />;
    case 'diagnostico-plano-estudos':
      return <PlanDiagnosticTool />;
    case 'modelo-caderno-de-erros':
      return <ErrorNotebookSheetTool examPresets={examPresets} />;
    case 'simulador-revisao-espacada':
      return <SpacedRepetitionSimulatorTool />;
  }
}
