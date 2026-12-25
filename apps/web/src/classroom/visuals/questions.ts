// Questions to start from, for each subject. Each opens on one of the library's visuals.
import type { Area } from '../../../../../packages/protocol/src/visual-library';

type Question = { id: string; prompt: string };
export const questions: Record<Area | 'any', Question[]> = {
  science: [
    { id: 'heart', prompt: 'How does blood move through the heart?' },
    { id: 'photosynthesis', prompt: 'How does a plant make its food?' },
    { id: 'volcano', prompt: 'What makes a volcano erupt?' },
  ],
  maths: [
    { id: 'derivative', prompt: 'What does a derivative really show?' },
    { id: 'pythagoras', prompt: 'Why does the Pythagoras theorem work?' },
    { id: 'solid', prompt: 'How do I find the volume of a cone?' },
  ],
  social: [
    { id: 'independence', prompt: 'How did India win its independence?' },
    { id: 'indus', prompt: 'What was life like in the Indus Valley cities?' },
    { id: 'silk-road', prompt: 'Why was the Silk Road so important?' },
  ],
  any: [
    { id: 'heart', prompt: 'How does blood move through the heart?' },
    { id: 'pythagoras', prompt: 'Why does the Pythagoras theorem work?' },
    { id: 'independence', prompt: 'How did India win its independence?' },
  ],
};
