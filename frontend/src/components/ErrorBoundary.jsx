import React from 'react';
import { AlertTriangle, Home, RotateCw } from 'lucide-react';
import Button from './ui/Button.jsx';
import { Card } from './ui/Card.jsx';

function isChunkLoadError(err) {
  const msg = String(err?.message || '');
  return (
    err?.name === 'ChunkLoadError' ||
    /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk/i.test(
      msg
    )
  );
}

/**
 * Catches runtime render errors and failed lazy route chunk loads,
 * presenting a calm Savor recovery UI instead of a blank screen.
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
    this.handleReload = this.handleReload.bind(this);
    this.handleGoHome = this.handleGoHome.bind(this);
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error) {
    if (this.props.onError) {
      this.props.onError(error);
    }
  }

  componentDidUpdate(prevProps) {
    if (this.state.hasError && this.props.resetKey !== prevProps.resetKey) {
      this.setState({ hasError: false, error: null });
    }
  }

  handleReload() {
    window.location.reload();
  }

  handleGoHome() {
    this.setState({ hasError: false, error: null });
    window.location.assign('/');
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const chunkError = isChunkLoadError(this.state.error);
    const title = chunkError
      ? 'A new update is ready'
      : 'Something went wrong loading this view';
    const description = chunkError
      ? 'Looks like this page could not finish loading after an update or connection hiccup. Reload to grab the latest version.'
      : 'No meal plans were changed. Try reloading the page or heading back home.';

    return (
      <div
        role="alert"
        className="flex min-h-[320px] items-center justify-center px-4 py-12"
      >
        <Card className="w-full max-w-md p-6 text-center sm:p-8">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-savor-warningBg text-savor-warningFg">
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-savor-fg">{title}</h1>
          <p className="mt-2 text-xs leading-relaxed text-savor-secondary sm:text-sm">
            {description}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <Button onClick={this.handleReload}>
              <RotateCw className="h-4 w-4" aria-hidden="true" />
              Reload page
            </Button>
            <Button variant="secondary" onClick={this.handleGoHome}>
              <Home className="h-4 w-4" aria-hidden="true" />
              Go home
            </Button>
          </div>
        </Card>
      </div>
    );
  }
}
