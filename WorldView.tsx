import { Suspense, type ComponentType, type LazyExoticComponent } from 'react';
import { useSave } from '../lib/store';
import { useUI } from '../lib/ui';
import { FallbackBoundary, LoadGuard, markWebglBroken } from './guards';
import type { Quality } from '../types';

export interface SceneProps {
  quality: Quality;
  reduced: boolean;
}

/** Выбирает 3D или 2D реализацию сцены. 3D-модули грузятся лениво. */
export function WorldView({
  three: Three,
  flat: Flat,
}: {
  three: LazyExoticComponent<ComponentType<SceneProps>>;
  flat: ComponentType<SceneProps>;
}) {
  const { settings } = useSave();
  const { webglBroken } = useUI();
  const props: SceneProps = { quality: settings.quality, reduced: settings.reducedMotion };
  if (settings.quality === 'low' || webglBroken) return <Flat {...props} quality="low" />;
  return (
    <FallbackBoundary fallback={<Flat {...props} quality="low" />} onError={markWebglBroken}>
      <Suspense fallback={<LoadGuard />}>
        <Three {...props} />
      </Suspense>
    </FallbackBoundary>
  );
}
