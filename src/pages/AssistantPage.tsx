import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import { SmartIcon } from "../components/SmartIcon";
import { getCloudSession, sendAssistantMessage, type AssistantMessage } from "../lib/cloudApi";
import { dateKey, displayTime, makeId } from "../lib/smartdayUtils";
import { useSmartDay } from "../lib/useSmartDay";

type ChatMessage = AssistantMessage & { id: string };
type RecognitionResult = ArrayLike<{ transcript: string }>;
type RecognitionEvent = { results: ArrayLike<RecognitionResult> };
type RecognitionInstance = {
  lang: string;
  interimResults: boolean;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type RecognitionConstructor = new () => RecognitionInstance;

const initialMessage: ChatMessage = {
  id: "welcome",
  role: "assistant",
  content: "Hi! I’m your Smart Day planning companion. Tell me what you’re working toward, and we’ll make a calm, realistic plan.",
};

function recognitionConstructor(): RecognitionConstructor | undefined {
  const speechWindow = window as Window & {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
}

export default function AssistantPage() {
  const { data } = useSmartDay();
  const [messages, setMessages] = useState<ChatMessage[]>([initialMessage]);
  const [draft, setDraft] = useState("");
  const [includePlan, setIncludePlan] = useState(false);
  const [readReplies, setReadReplies] = useState(false);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState("");
  const endOfMessages = useRef<HTMLDivElement>(null);
  const recognition = useRef<RecognitionInstance | null>(null);
  const session = getCloudSession();
  const Recognition = recognitionConstructor();
  const readAloudSupported = "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";
  const todayTasks = data.tasks.filter((task) => task.scheduledDate === dateKey() && !task.isCompleted);

  useEffect(() => {
    endOfMessages.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy]);

  useEffect(() => () => {
    recognition.current?.stop();
    window.speechSynthesis?.cancel();
  }, []);

  const buildPlanContext = () => {
    const tasks = todayTasks.length
      ? todayTasks.slice(0, 20).map((task) => `- ${task.title}${task.startTime ? ` at ${displayTime(task.startTime, data.settings.timeFormat)}` : ""}${task.durationMinutes ? ` (${task.durationMinutes} min)` : ""}`).join("\n")
      : "- No open tasks scheduled for today.";
    const habits = data.habits.length
      ? data.habits.slice(0, 12).map((habit) => `- ${habit.name}`).join("\n")
      : "- No habits have been added.";
    return `Today's open tasks:\n${tasks}\n\nHabits:\n${habits}`;
  };

  const send = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    const content = draft.trim();
    if (!content || busy) return;
    if (!session) {
      setError("Sign in to a database account to use the AI assistant.");
      return;
    }

    const updatedMessages = [...messages, { id: makeId(), role: "user" as const, content }];
    setMessages(updatedMessages);
    setDraft("");
    setError("");
    setBusy(true);

    try {
      const recentMessages = updatedMessages
        .filter((message) => message.id !== "welcome")
        .slice(-10)
        .map(({ role, content: messageContent }) => ({ role, content: messageContent }));
      const response = await sendAssistantMessage(
        session.token,
        recentMessages,
        includePlan ? buildPlanContext() : undefined,
      );
      const reply: ChatMessage = { id: makeId(), role: "assistant", content: response.reply };
      setMessages((current) => [...current, reply]);
      if (readReplies && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(response.reply);
        utterance.onend = () => setSpeaking(false);
        utterance.onerror = () => setSpeaking(false);
        setSpeaking(true);
        window.speechSynthesis.speak(utterance);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The assistant could not respond. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const startVoiceInput = () => {
    if (!Recognition || listening) return;
    setError("");
    const nextRecognition = new Recognition();
    nextRecognition.lang = navigator.language || "en-US";
    nextRecognition.interimResults = false;
    nextRecognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript?.trim();
      if (transcript) setDraft((current) => current ? `${current} ${transcript}` : transcript);
    };
    nextRecognition.onerror = (event) => {
      setError(event.error === "not-allowed"
        ? "Microphone access was blocked. Allow microphone access in your browser settings to use voice input."
        : "Voice input stopped. You can type your message instead.");
      setListening(false);
      recognition.current = null;
    };
    nextRecognition.onend = () => {
      setListening(false);
      recognition.current = null;
    };
    recognition.current = nextRecognition;
    setListening(true);
    try {
      nextRecognition.start();
    } catch (reason) {
      setListening(false);
      recognition.current = null;
      setError(reason instanceof Error ? reason.message : "Voice input could not start.");
    }
  };

  const stopVoiceInput = () => recognition.current?.stop();

  const stopSpeaking = () => {
    window.speechSynthesis?.cancel();
    setSpeaking(false);
  };

  const handleComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void send();
    }
  };

  return (
    <div className="assistant-page">
      <header className="assistant-intro">
        <div>
          <p className="eyebrow">YOUR CALM, CLEVER CO-PILOT</p>
          <h2>Plan it together.</h2>
          <p className="page-description">Turn a busy day into a clear next step, with practical ideas shaped around your pace.</p>
        </div>
        <span className="assistant-orbit" aria-hidden="true"><SmartIcon name="sparkles" size={27} /></span>
      </header>

      <section className="assistant-chat surface-card" aria-label="Smart Day AI chat">
        <div className="assistant-chat-header">
          <span className="assistant-avatar"><SmartIcon name="sparkles" size={19} /></span>
          <div><strong>Smart Day assistant</strong><span>OpenRouter · GPT-OSS · free tier</span></div>
          <span className="assistant-online"><i /> Server-side</span>
        </div>

        <div className="assistant-messages" aria-live="polite" aria-relevant="additions text">
          {messages.map((message) => (
            <article key={message.id} className={`assistant-message ${message.role}`}>
              {message.role === "assistant" && <span className="assistant-message-avatar"><SmartIcon name="sparkles" size={15} /></span>}
              <p>{message.content}</p>
            </article>
          ))}
          {busy && <div className="assistant-typing" role="status"><span /><span /><span /><span className="visually-hidden">Assistant is thinking</span></div>}
          <div ref={endOfMessages} />
        </div>

        {session ? (
          <div className="assistant-composer">
            <label className="assistant-option">
              <input type="checkbox" checked={includePlan} onChange={(event) => setIncludePlan(event.target.checked)} />
              <span>Include today’s task titles and habits</span>
            </label>
            {readAloudSupported && <label className="assistant-option">
              <input type="checkbox" checked={readReplies} onChange={(event) => {
                setReadReplies(event.target.checked);
                if (!event.target.checked) stopSpeaking();
              }} />
              <span>Read replies aloud</span>
            </label>}
            <form className="assistant-input-row" onSubmit={(event) => void send(event)}>
              <textarea
                aria-label="Message the Smart Day assistant"
                placeholder="What would make today feel successful?"
                value={draft}
                maxLength={4000}
                rows={2}
                disabled={busy}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={handleComposerKeyDown}
              />
              {Recognition && (
                <button type="button" className={`assistant-icon-button${listening ? " active" : ""}`} onClick={listening ? stopVoiceInput : startVoiceInput} aria-label={listening ? "Stop voice input" : "Start voice input"} title={listening ? "Stop voice input" : "Speak your message"}>
                  <SmartIcon name={listening ? "close" : "mic"} size={19} />
                </button>
              )}
              {speaking && <button type="button" className="assistant-icon-button" onClick={stopSpeaking} aria-label="Stop spoken reply" title="Stop spoken reply"><SmartIcon name="pause" size={19} /></button>}
              <button type="submit" className="assistant-send" disabled={busy || !draft.trim()} aria-label="Send message" title="Send message"><SmartIcon name="arrow-up" size={19} /></button>
            </form>
            {error && <p className="assistant-error" role="alert">{error}</p>}
            <p className="assistant-privacy">Your messages are sent to the AI provider to generate a reply. Avoid sharing sensitive information. {Recognition ? "Voice input uses your browser’s speech service." : "Voice input is not supported by this browser."}</p>
          </div>
        ) : (
          <div className="assistant-signin">
            <p>Sign in to a database account to chat. Your provider key stays on the server.</p>
            <Link className="button button-primary" to="/login?account=database">Sign in to continue</Link>
            <Link className="assistant-create-account" to="/signup?account=database">Create a database account</Link>
          </div>
        )}
      </section>
      <p className="assistant-disclaimer">AI can make mistakes. Review suggestions before changing your schedule.</p>
    </div>
  );
}
