import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentGroup,
  AttachmentMedia,
  AttachmentTitle,
  AttachmentTrigger,
} from "@sosthirbazar/ui/elements/attachment";
import { Avatar, AvatarFallback } from "@sosthirbazar/ui/elements/avatar";
import { Bubble, BubbleContent, BubbleGroup, BubbleReactions } from "@sosthirbazar/ui/elements/bubble";
import { Marker, MarkerContent, MarkerIcon } from "@sosthirbazar/ui/elements/marker";
import {
  Message,
  MessageAvatar,
  MessageContent,
  MessageFooter,
  MessageGroup,
  MessageHeader,
} from "@sosthirbazar/ui/elements/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@sosthirbazar/ui/elements/message-scroller";
import {
  Questionnaire,
  QuestionnaireActions,
  QuestionnaireChoice,
  QuestionnaireChoiceDescription,
  QuestionnaireChoices,
  QuestionnaireDescription,
  QuestionnaireError,
  QuestionnaireInput,
  QuestionnaireItem,
  QuestionnaireNext,
  QuestionnairePrevious,
  QuestionnaireProgress,
  QuestionnaireSkip,
  QuestionnaireSubmit,
  QuestionnaireTitle,
} from "@sosthirbazar/ui/elements/questionnaire";
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@sosthirbazar/ui/elements/trace";
import type { Section } from "../types";
import { Block, Glyph, longText, Page, pictureUrl } from "./shared";

const bubbleVariants = [
  "default",
  "secondary",
  "muted",
  "tinted",
  "outline",
  "ghost",
  "destructive",
] as const;

function Bubbles() {
  return (
    <Block title="Bubble">
      <BubbleGroup className="max-w-xl">
        {bubbleVariants.map((variant, index) => (
          <Bubble key={variant} variant={variant} align={index % 2 === 0 ? "start" : "end"}>
            <BubbleContent>This is the {variant} bubble.</BubbleContent>
          </Bubble>
        ))}
        <Bubble variant="secondary">
          <BubbleContent className="break-words">{longText}</BubbleContent>
          <BubbleReactions side="bottom" align="end">
            <span>2 likes</span>
          </BubbleReactions>
        </Bubble>
        <Bubble variant="muted" align="end">
          <BubbleContent>With reactions on top</BubbleContent>
          <BubbleReactions side="top" align="start">
            <span>1 heart</span>
          </BubbleReactions>
        </Bubble>
      </BubbleGroup>
    </Block>
  );
}

function Messages() {
  return (
    <Block title="Message and marker">
      <MessageGroup className="max-w-xl">
        <Marker variant="separator">
          <MarkerContent>Monday, 5 January 2026</MarkerContent>
        </Marker>
        <Message>
          <MessageAvatar>
            <Avatar size="sm">
              <AvatarFallback>AL</AvatarFallback>
            </Avatar>
          </MessageAvatar>
          <MessageContent>
            <MessageHeader>Ada, 09:30</MessageHeader>
            <Bubble>
              <BubbleContent>Hello there.</BubbleContent>
            </Bubble>
            <MessageFooter>Delivered</MessageFooter>
          </MessageContent>
        </Message>
        <Message align="end">
          <MessageContent>
            <MessageHeader>You, 09:31</MessageHeader>
            <Bubble variant="secondary" align="end">
              <BubbleContent className="break-words">{longText}</BubbleContent>
            </Bubble>
            <MessageFooter>Read</MessageFooter>
          </MessageContent>
        </Message>
        <Marker variant="border">
          <MarkerIcon>
            <Glyph name="info" />
          </MarkerIcon>
          <MarkerContent>Ada joined the conversation</MarkerContent>
        </Marker>
        <Marker>
          <MarkerContent>A plain marker</MarkerContent>
        </Marker>
      </MessageGroup>
    </Block>
  );
}

function Scrollers() {
  return (
    <Block title="Message scroller">
      <MessageScrollerProvider>
        <MessageScroller className="relative h-56 max-w-md rounded-lg border">
          <MessageScrollerViewport aria-label="Conversation">
            <MessageScrollerContent>
              {Array.from({ length: 12 }, (_, index) => index + 1).map((number) => (
                <MessageScrollerItem
                  key={number}
                  messageId={`m${number}`}
                  scrollAnchor={number === 12}
                >
                  <p className="p-2 text-sm">Message {number}</p>
                </MessageScrollerItem>
              ))}
            </MessageScrollerContent>
          </MessageScrollerViewport>
          <MessageScrollerButton className="absolute end-2 bottom-2" />
        </MessageScroller>
      </MessageScrollerProvider>
    </Block>
  );
}

function Attachments() {
  return (
    <Block title="Attachment">
      <AttachmentGroup className="max-w-xl">
        {(["idle", "uploading", "processing", "error", "done"] as const).map((state) => (
          <Attachment key={state} state={state}>
            <AttachmentMedia>
              <Glyph name="file" />
            </AttachmentMedia>
            <AttachmentContent>
              <AttachmentTitle>report-{state}.pdf</AttachmentTitle>
              <AttachmentDescription>State: {state}</AttachmentDescription>
            </AttachmentContent>
            <AttachmentActions>
              <AttachmentAction aria-label={`Remove report-${state}.pdf`}>
                <Glyph name="plus" />
              </AttachmentAction>
            </AttachmentActions>
          </Attachment>
        ))}
        {(["sm", "xs"] as const).map((size) => (
          <Attachment key={size} size={size}>
            <AttachmentContent>
              <AttachmentTitle>Size {size}</AttachmentTitle>
            </AttachmentContent>
          </Attachment>
        ))}
        <Attachment orientation="vertical">
          <AttachmentMedia variant="image">
            <img src={pictureUrl} alt="" width={64} height={64} />
          </AttachmentMedia>
          <AttachmentContent>
            <AttachmentTitle>Vertical</AttachmentTitle>
          </AttachmentContent>
        </Attachment>
        <Attachment>
          <AttachmentTrigger>
            <AttachmentContent>
              <AttachmentTitle className="break-all">{longText}.pdf</AttachmentTitle>
            </AttachmentContent>
          </AttachmentTrigger>
        </Attachment>
      </AttachmentGroup>
    </Block>
  );
}

function Traces() {
  return (
    <Block title="Trace">
      <Trace className="max-w-xl">
        {(["pending", "running", "error"] as const).map((status) => (
          <TraceLine key={status} status={status}>
            <TraceIcon>
              <Glyph name="check" />
            </TraceIcon>
            <TraceTitle>Step is {status}</TraceTitle>
            <TraceDescription>Details of the {status} step.</TraceDescription>
          </TraceLine>
        ))}
        <TraceCollapsible>
          <TraceCollapsibleTrigger>
            <TraceTitle>Expandable step</TraceTitle>
          </TraceCollapsibleTrigger>
          <TraceCollapsibleContent>
            <p className="break-words text-sm">{longText}</p>
          </TraceCollapsibleContent>
        </TraceCollapsible>
      </Trace>
    </Block>
  );
}

function Questions() {
  return (
    <Block title="Questionnaire">
      <Questionnaire
        className="max-w-md"
        defaultItem="color"
        shortcuts="numbers"
        items={[
          {
            name: "color",
            required: true,
            choices: [{ value: "red" }, { value: "blue" }, { value: "green", disabled: true }],
          },
          { name: "note" },
        ]}
      >
        <QuestionnaireProgress className="text-muted-foreground text-sm">
          Two questions
        </QuestionnaireProgress>
        <QuestionnaireItem name="color" required>
          <QuestionnaireTitle>Pick a color</QuestionnaireTitle>
          <QuestionnaireDescription>One answer is needed.</QuestionnaireDescription>
          <QuestionnaireChoices>
            <QuestionnaireChoice value="red">
              Red
              <QuestionnaireChoiceDescription>A warm color</QuestionnaireChoiceDescription>
            </QuestionnaireChoice>
            <QuestionnaireChoice value="blue">Blue</QuestionnaireChoice>
            <QuestionnaireChoice value="green" disabled>
              Green (unavailable)
            </QuestionnaireChoice>
          </QuestionnaireChoices>
          <QuestionnaireError>Choose a color to continue.</QuestionnaireError>
        </QuestionnaireItem>
        <QuestionnaireItem name="note">
          <QuestionnaireTitle>Add a note</QuestionnaireTitle>
          <QuestionnaireInput aria-label="Note" />
        </QuestionnaireItem>
        <QuestionnaireActions>
          <QuestionnairePrevious />
          <QuestionnaireSkip />
          <QuestionnaireNext />
          <QuestionnaireSubmit />
        </QuestionnaireActions>
      </Questionnaire>
    </Block>
  );
}

function ChatPage() {
  return (
    <Page>
      <Bubbles />
      <Messages />
      <Scrollers />
      <Attachments />
      <Traces />
      <Questions />
    </Page>
  );
}

export const chat: Section = {
  id: "elements-chat",
  group: "Elements",
  title: "Chat",
  Content: ChatPage,
};
