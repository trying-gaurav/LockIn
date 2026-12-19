import React from "react";

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "Unexpected application error.",
    };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error("LockkIn(x) ErrorBoundary caught:", error, info.componentStack);
  }

  override render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#000000] text-[#F4F3EF] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-[26px] bg-[#080808] border border-white/12 p-7 space-y-4 shadow-2xl">
            <div className="text-xs font-bold uppercase tracking-wider text-[#2E8BFF]">
              LockkIn(x) Recovery
            </div>
            <h1 className="font-display text-2xl font-bold">
              Something went wrong
            </h1>
            <p className="text-xs text-[#F4F3EF]/70 leading-relaxed break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-[#2E8BFF] text-white text-xs font-semibold cursor-pointer"
            >
              Reload LockkIn(x)
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
