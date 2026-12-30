import React from "react";

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "Something went wrong rendering the popup.",
    };
  }

  componentDidCatch(error: Error) {
    console.error("[InkNode Extension] Popup ErrorBoundary caught:", error);
  }

  handleRecover = () => {
    this.setState({ hasError: false, message: "" });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            width: "360px",
            minHeight: "200px",
            background: "#0c0c0e",
            color: "#fafafa",
            padding: "24px 18px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            textAlign: "center",
            fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
            gap: "10px",
          }}
        >
          <div style={{ fontSize: "15px", fontWeight: 600 }}>Unable to render view</div>
          <div style={{ fontSize: "12px", color: "#a1a1aa", lineHeight: 1.45 }}>
            {this.state.message}
          </div>
          <button
            type="button"
            onClick={this.handleRecover}
            style={{
              marginTop: "6px",
              padding: "8px 16px",
              borderRadius: "9999px",
              border: "1px solid #fafafa",
              background: "#fafafa",
              color: "#09090b",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Recover safely
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
