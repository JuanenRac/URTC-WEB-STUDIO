// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
// A part of the page that throws while it is drawn takes down only itself: React would otherwise remove the whole page, STOP ALL
// with it, while something may still be on.
import React from 'react';
import { useTranslation } from 'react-i18next';
import { runAllSafeOff } from '../lib/safeOff';

const Fallback: React.FC<{ page: boolean }> = ({ page }) => {
  const { t } = useTranslation();
  return (
    <div role="alert" data-testid={`error-${page ? 'page' : 'tab'}`} className="m-2 p-4 rounded-lg bg-red-950/80 text-red-200 border border-red-800/80 text-xs space-y-2">
      <p className="font-bold">{t('app.tab_error_title', 'This part of the page could not be drawn')}</p>
      <p>{page
        ? t('app.page_error_text', 'The page stopped working and nothing can be sent from it. The board cuts its outputs by its own timeout; use the physical stop if something is still on, then reload.')
        : t('app.tab_error_text', 'The rest of the page, and STOP ALL, keep working. Reload the page to try again.')}</p>
      <button onClick={() => window.location.reload()} className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700">{t('selfupdate.reload', 'Reload')}</button>
    </div>
  );
};

interface Props { children: React.ReactNode; /** The boundary around the whole application, not around one of its tabs. */ page?: boolean }

export class ErrorBoundary extends React.Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() { return { failed: true }; }

  componentDidCatch(error: unknown) {
    console.error(error);
    if (this.props.page) void runAllSafeOff();
  }

  render() {
    return this.state.failed ? <Fallback page={this.props.page === true} /> : this.props.children;
  }
}
