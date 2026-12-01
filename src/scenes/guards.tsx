import { Component, useEffect, type ReactNode } from 'react';
import { ui } from '../lib/ui';

/** Перехватывает ошибки 3D и переключает сайт на 2D-версию. */
export class FallbackBoundary extends Component<{ children: ReactNode; fallback: ReactNode; onError?: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err: unknown) {
    console.warn('[вселенная] 3D недоступно, включаю 2D-версию:', err);
    this.props.onError?.();
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function markWebglBroken() {
  if (!ui.get().webglBroken) {
    ui.patch({ webglBroken: true });
    ui.toast('Включена облегчённая версия — весь контент на месте');
  }
}

/** Защита от бесконечной загрузки: если чанк 3D не загрузился за N секунд — 2D. */
export function LoadGuard({ ms = 12000 }: { ms?: number }) {
  useEffect(() => {
    const t = setTimeout(markWebglBroken, ms);
    return () => clearTimeout(t);
  }, [ms]);
  return (
    <div className="boot" style={{ background: 'transparent' }}>
      <div className="boot-star" />
    </div>
  );
}
