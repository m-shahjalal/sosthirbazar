import { Alert, AlertAction, AlertDescription, AlertTitle } from "@sosthirbazar/ui/elements/alert";
import { Button } from "@sosthirbazar/ui/elements/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@sosthirbazar/ui/elements/empty";
import { Progress, ProgressLabel, ProgressValue } from "@sosthirbazar/ui/elements/progress";
import { Skeleton } from "@sosthirbazar/ui/elements/skeleton";
import { Spinner } from "@sosthirbazar/ui/elements/spinner";
import { createToastManager, Toaster } from "@sosthirbazar/ui/elements/toast";
import type { Section } from "../types";
import { Block, Glyph, longText, Page, Row } from "./shared";

function Alerts() {
  return (
    <Block title="Alert">
      <div className="grid max-w-2xl gap-3">
        <Alert>
          <Glyph name="info" />
          <AlertTitle>Heads up</AlertTitle>
          <AlertDescription>Your changes are saved as a draft.</AlertDescription>
        </Alert>
        <Alert variant="destructive">
          <Glyph name="info" />
          <AlertTitle>Could not save</AlertTitle>
          <AlertDescription>The server did not answer. Try again in a minute.</AlertDescription>
        </Alert>
        <Alert>
          <AlertTitle>Without an icon</AlertTitle>
          <AlertDescription>The title and the text line up on their own.</AlertDescription>
        </Alert>
        <Alert>
          <Glyph name="mail" />
          <AlertTitle>With an action</AlertTitle>
          <AlertDescription>The action sits in the corner.</AlertDescription>
          <AlertAction>
            <Button size="xs" variant="outline">
              Undo
            </Button>
          </AlertAction>
        </Alert>
        <Alert variant="destructive">
          <Glyph name="info" />
          <AlertTitle>{longText}</AlertTitle>
          <AlertDescription>{longText}</AlertDescription>
        </Alert>
      </div>
    </Block>
  );
}

function Progresses() {
  return (
    <Block title="Progress">
      <div className="grid max-w-xl gap-4">
        <Progress value={0}>
          <ProgressLabel>Empty</ProgressLabel>
          <ProgressValue />
        </Progress>
        <Progress value={45}>
          <ProgressLabel>Uploading</ProgressLabel>
          <ProgressValue />
        </Progress>
        <Progress value={100}>
          <ProgressLabel>Complete</ProgressLabel>
          <ProgressValue />
        </Progress>
        <Progress value={null}>
          <ProgressLabel>Waiting for the server</ProgressLabel>
        </Progress>
        <Progress value={70}>
          <ProgressLabel>{longText}</ProgressLabel>
          <ProgressValue />
        </Progress>
        <Progress value={60} aria-label="Progress without a visible label" />
      </div>
    </Block>
  );
}

function Spinners() {
  return (
    <Block title="Spinner and skeleton">
      <Row>
        <Spinner />
        <Spinner className="size-6" />
        <Spinner className="size-8 text-primary" />
        <span className="text-muted-foreground text-sm">Each spinner is announced as Loading.</span>
      </Row>
      <div className="grid max-w-md gap-3" aria-hidden="true">
        <div className="flex items-center gap-3">
          <Skeleton className="size-10 rounded-full" />
          <div className="grid flex-1 gap-2">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        </div>
        <Skeleton className="h-24 w-full" />
      </div>
    </Block>
  );
}

const manager = createToastManager();

function Toasts() {
  return (
    <Block
      title="Toast"
      note="These toasts use their own manager, so they do not mix with the app's."
    >
      <Toaster toastManager={manager}>
        <Row>
          {(["info", "success", "warning", "error", "loading"] as const).map((type) => (
            <Button
              key={type}
              variant="outline"
              size="sm"
              onClick={() =>
                manager.add({
                  type,
                  title: `A ${type} toast`,
                  description: "Shown by the element showcase.",
                })
              }
            >
              Show {type}
            </Button>
          ))}
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              manager.add({
                title: "With an action",
                description: longText,
                actionProps: { children: "Undo" },
              })
            }
          >
            Show with action
          </Button>
        </Row>
      </Toaster>
    </Block>
  );
}

function Empties() {
  return (
    <Block title="Empty">
      <div className="grid gap-4 sm:grid-cols-2">
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Glyph name="file" />
            </EmptyMedia>
            <EmptyTitle>No files</EmptyTitle>
            <EmptyDescription>Upload a file to see it here.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button size="sm">Upload</Button>
          </EmptyContent>
        </Empty>
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia>
              <Glyph name="search" />
            </EmptyMedia>
            <EmptyTitle>{longText}</EmptyTitle>
            <EmptyDescription>{longText}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    </Block>
  );
}

function FeedbackPage() {
  return (
    <Page>
      <Alerts />
      <Progresses />
      <Spinners />
      <Toasts />
      <Empties />
    </Page>
  );
}

export const feedback: Section = {
  id: "elements-feedback",
  group: "Elements",
  title: "Feedback",
  Content: FeedbackPage,
};
