import { createRoot } from 'react-dom/client';
import { lazy, Suspense } from 'react';
import App from './App';
import './styles.css';

// Редактор контента доступен только при `npm run dev` по адресу /#/editor
const Editor = import.meta.env.DEV ? lazy(() => import('./editor/Editor')) : null;
const isEditor = import.meta.env.DEV && location.hash.startsWith('#/editor');

createRoot(document.getElementById('root')!).render(
  isEditor && Editor ? (
    <Suspense fallback={null}>
      <Editor />
    </Suspense>
  ) : (
    <App />
  ),
);
