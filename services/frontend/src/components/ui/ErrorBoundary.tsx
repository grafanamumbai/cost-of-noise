import { Component, ErrorInfo, ReactNode } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : "Something went wrong while showing this page.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("KuberPay ErrorBoundary caught:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="kp-card p-8 max-w-lg mx-auto my-12 text-center space-y-4">
          <div className="h-10 w-10 rounded-md bg-[#C65B55]/10 border border-[#C65B55]/30 text-[#C65B55] flex items-center justify-center mx-auto">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[#1A2433]">
              Something went wrong on this screen
            </h2>
            <p className="text-xs font-mono text-[#525E6D] mt-1">{this.state.message}</p>
          </div>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: "" })}
            className="kp-press inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#88A5C3] text-white text-xs font-medium hover:bg-[#7191B2]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Try Again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
