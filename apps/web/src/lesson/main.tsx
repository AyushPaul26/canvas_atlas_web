import { createRoot } from 'react-dom/client';
import { OrbitLesson } from './OrbitLesson';

const root = document.getElementById('orbit-lesson');

if (root) createRoot(root).render(<OrbitLesson />);
