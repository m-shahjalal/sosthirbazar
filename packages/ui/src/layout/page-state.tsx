import { useTranslations } from "@sosthirbazar/i18n";
import { BanIcon, FileQuestionIcon, InboxIcon, TriangleAlertIcon } from "lucide-react";
import type { ComponentType, ReactNode } from "react";
import { Button } from "../elements/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia } from "../elements/empty";
import { cn } from "../lib/cn";

type StateProps = {
  title?: ReactNode;
  description?: ReactNode;
  /** Actions such as a link home, rendered below the text. */
  action?: ReactNode;
  className?: string;
  /** Use 2 when the state sits inside a page that already has its own h1. Default 1. */
  headingLevel?: 1 | 2;
};

function PageState({
  icon: Icon,
  title,
  description,
  action,
  className,
  role,
  headingLevel = 1,
  children,
}: StateProps & {
  icon: ComponentType<{ className?: string }>;
  title: ReactNode;
  role?: "alert";
  children?: ReactNode;
}) {
  const Heading = headingLevel === 2 ? "h2" : "h1";
  return (
    <Empty data-slot="page-state" role={role} className={cn("min-h-80 border", className)}>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon aria-hidden="true" />
        </EmptyMedia>
        <Heading className="cn-font-heading text-lg font-medium tracking-tight">{title}</Heading>
        {description ? <EmptyDescription>{description}</EmptyDescription> : null}
      </EmptyHeader>
      {children || action ? (
        <EmptyContent>
          {children}
          {action}
        </EmptyContent>
      ) : null}
    </Empty>
  );
}

export function ForbiddenState({ title, description, ...rest }: StateProps) {
  const t = useTranslations("layout");
  return (
    <PageState
      icon={BanIcon}
      title={title ?? t("state.forbidden.title")}
      description={description ?? t("state.forbidden.description")}
      {...rest}
    />
  );
}

export function NotFoundState({ title, description, ...rest }: StateProps) {
  const t = useTranslations("layout");
  return (
    <PageState
      icon={FileQuestionIcon}
      title={title ?? t("state.notFound.title")}
      description={description ?? t("state.notFound.description")}
      {...rest}
    />
  );
}

export type ErrorStateProps = StateProps & {
  onRetry?: () => void;
  /** Support reference such as an error digest, shown as text. */
  reference?: string;
};

export function ErrorState({ title, description, onRetry, reference, ...rest }: ErrorStateProps) {
  const t = useTranslations("layout");
  return (
    <PageState
      icon={TriangleAlertIcon}
      role="alert"
      title={title ?? t("state.error.title")}
      description={description ?? t("state.error.description")}
      {...rest}
    >
      {onRetry ? (
        <Button type="button" onClick={onRetry}>
          {t("state.error.retry")}
        </Button>
      ) : null}
      {reference ? (
        <p className="text-xs text-muted-foreground">
          {t("state.error.reference", { id: reference })}
        </p>
      ) : null}
    </PageState>
  );
}

export function EmptyPageState({ title, description, ...rest }: StateProps) {
  const t = useTranslations("layout");
  return (
    <PageState
      icon={InboxIcon}
      title={title ?? t("state.empty.title")}
      description={description ?? t("state.empty.description")}
      {...rest}
    />
  );
}
