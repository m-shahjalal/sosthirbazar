import { useTranslations } from "@sosthirbazar/i18n";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button } from "../elements/button";

interface Props {
  children: ReactNode;
  onClose: () => void;
}

export class OverlayBoundary extends Component<Props, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  override render() {
    return this.state.failed ? <Failed onClose={this.props.onClose} /> : this.props.children;
  }
}

function Failed({ onClose }: { onClose: () => void }) {
  const t = useTranslations("overlay");
  return (
    <div className="grid gap-4">
      <p role="alert">{t("contentFailed")}</p>
      <Button type="button" onClick={onClose}>
        {t("close")}
      </Button>
    </div>
  );
}
