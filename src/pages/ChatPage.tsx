import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import ProfileAvatar from "../components/ProfileAvatar";
import { SmartIcon } from "../components/SmartIcon";
import {
  getCloudSession,
  loadChatMessages,
  loadChatRequests,
  searchPublicProfiles,
  sendChatMessage,
  sendChatAttachment,
  sendChatRequest,
  respondToChatRequest,
  type ChatMessage,
  type ChatRequest,
  type PublicProfile,
} from "../lib/cloudApi";
import { useSmartDay } from "../lib/useSmartDay";

type ChatTab = "people" | "requests" | "chats";
const MAX_CHAT_ATTACHMENT_SIZE = 25 * 1024 * 1024;

export default function ChatPage() {
  const { data } = useSmartDay();
  const [tab, setTab] = useState<ChatTab>(() =>
    new URLSearchParams(window.location.search).has("chat") ? "chats" : "people"
  );
  const [query, setQuery] = useState("");
  const [profiles, setProfiles] = useState<PublicProfile[]>([]);
  const [requests, setRequests] = useState<ChatRequest[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messagesRequestId, setMessagesRequestId] = useState("");
  const [activeRequestId, setActiveRequestId] = useState(() =>
    new URLSearchParams(window.location.search).get("chat") ?? ""
  );
  const [draft, setDraft] = useState("");
  const [searching, setSearching] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState("");
  const [searchError, setSearchError] = useState("");
  const threadEnd = useRef<HTMLDivElement>(null);
  const attachmentInput = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordingChunks = useRef<Blob[]>([]);
  const recordingTooLarge = useRef(false);
  const discardRecording = useRef(false);
  const loadedThreads = useRef(new Set<string>());
  const seenMessageIds = useRef(new Set<string>());
  const currentUserId = getCloudSession()?.user.id ?? "";
  const activeRequest = requests.find((request) => request.id === activeRequestId && request.status === "accepted");
  const visibleMessages = messagesRequestId === activeRequestId ? messages : [];

  const refreshRequests = useCallback(async () => {
    const updated = await loadChatRequests();
    setRequests(updated);
    return updated;
  }, []);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const updated = await loadChatRequests();
        if (active) {
          setRequests(updated);
          setError("");
        }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "Chat requests could not be loaded.");
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    const handleNotificationClick = (event: MessageEvent) => {
      if (event.data?.type !== "CHAT_OPEN" || typeof event.data.requestId !== "string") return;
      setActiveRequestId(event.data.requestId);
      setTab("chats");
    };
    navigator.serviceWorker?.addEventListener("message", handleNotificationClick);
    return () => navigator.serviceWorker?.removeEventListener("message", handleNotificationClick);
  }, []);

  useEffect(() => {
    let active = true;
    const term = query.trim();
    if (term.length < 2) return () => { active = false; };
    const timer = window.setTimeout(() => {
      void searchPublicProfiles(term).then((results) => {
        if (active) setProfiles(results);
      }).catch((reason: unknown) => {
        if (active) setSearchError(reason instanceof Error ? reason.message : "Profiles could not be searched.");
      }).finally(() => {
        if (active) setSearching(false);
      });
    }, 300);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    if (!activeRequestId) return;
    let active = true;
    const requestId = activeRequestId;
    const refresh = async () => {
      try {
        const latest = await loadChatMessages(requestId);
        if (active) {
          const isFirstLoad = !loadedThreads.current.has(requestId);
          for (const message of latest) {
            if (
              !isFirstLoad &&
              message.senderId !== currentUserId &&
              !seenMessageIds.current.has(message.id) &&
              document.hidden &&
              data.settings.notificationsEnabled &&
              "Notification" in window &&
              Notification.permission === "granted"
            ) {
              const title = activeRequest?.otherProfile.displayName ?? "New Smart Day message";
              const notificationBody = message.body ||
                (message.attachmentType?.startsWith("audio/")
                  ? "Sent a voice message."
                  : `Sent a file: ${message.attachmentName ?? "attachment"}`);
              const notificationOptions: NotificationOptions = {
                body: notificationBody,
                tag: `chat:${message.id}`,
                icon: "/logo.png",
                data: { type: "chat", requestId, url: `/messages?chat=${encodeURIComponent(requestId)}` },
              };
              try {
                const registration = await navigator.serviceWorker?.getRegistration();
                if (registration) await registration.showNotification(title, notificationOptions);
                else new Notification(title, notificationOptions);
              } catch (reason) {
                console.warn("Could not display an incoming chat notification.", reason);
              }
            }
            seenMessageIds.current.add(message.id);
          }
          loadedThreads.current.add(requestId);
          setMessages(latest);
          setMessagesRequestId(requestId);
          setError("");
        }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "Messages could not be loaded.");
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 3000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [activeRequestId, activeRequest, currentUserId, data.settings.notificationsEnabled]);

  useEffect(() => () => {
    discardRecording.current = true;
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") recorder.stop();
    recorder?.stream.getTracks().forEach((track) => track.stop());
  }, []);

  useEffect(() => {
    threadEnd.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  const performRequest = async (profile: PublicProfile) => {
    setBusyId(profile.userId);
    setError("");
    try {
      await sendChatRequest(profile.userId);
      await refreshRequests();
      setTab("requests");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The chat request could not be sent.");
    } finally {
      setBusyId("");
    }
  };

  const respond = async (request: ChatRequest, status: "accepted" | "rejected") => {
    setBusyId(request.id);
    setError("");
    try {
      await respondToChatRequest(request.id, status);
      await refreshRequests();
      if (status === "accepted") {
        setActiveRequestId(request.id);
        setTab("chats");
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The chat request could not be updated.");
    } finally {
      setBusyId("");
    }
  };

  const submitMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeRequest || sending || !draft.trim()) return;
    setSending(true);
    setError("");
    try {
      await sendChatMessage(activeRequest.id, draft);
      setDraft("");
      setMessages(await loadChatMessages(activeRequest.id));
      setMessagesRequestId(activeRequest.id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Your message could not be sent.");
    } finally {
      setSending(false);
    }
  };

  const submitAttachment = async (file?: File) => {
    if (!activeRequest || !file || sending) return;
    setSending(true);
    setError("");
    try {
      await sendChatAttachment(activeRequest.id, file);
      setMessages(await loadChatMessages(activeRequest.id));
      setMessagesRequestId(activeRequest.id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The attachment could not be sent.");
    } finally {
      setSending(false);
      if (attachmentInput.current) attachmentInput.current.value = "";
    }
  };

  const startVoiceRecording = async () => {
    if (!activeRequest || sending || recording) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Voice recording is not supported in this browser.");
      return;
    }
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"]
        .find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recordingChunks.current = [];
      recordingTooLarge.current = false;
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (!event.data.size) return;
        const totalSize = recordingChunks.current.reduce((total, chunk) => total + chunk.size, event.data.size);
        if (totalSize > MAX_CHAT_ATTACHMENT_SIZE) {
          recordingTooLarge.current = true;
          recorder.stop();
          return;
        }
        recordingChunks.current.push(event.data);
      };
      recorder.onstop = () => {
        stream?.getTracks().forEach((track) => track.stop());
        setRecording(false);
        if (discardRecording.current) return;
        if (recordingTooLarge.current) {
          setError("Voice messages must be smaller than 25 MB. Please record a shorter message.");
          return;
        }
        const blob = new Blob(recordingChunks.current, { type: recorder.mimeType || "audio/webm" });
        if (!blob.size) return;
        const extension = blob.type.includes("mp4") ? "m4a" : "webm";
        void submitAttachment(new File([blob], `voice-message.${extension}`, { type: blob.type }));
      };
      recorder.start(1000);
      discardRecording.current = false;
      setRecording(true);
      setError("");
    } catch (reason) {
      stream?.getTracks().forEach((track) => track.stop());
      setError(reason instanceof Error ? reason.message : "Microphone access was not available.");
    }
  };

  const stopVoiceRecording = () => {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  };

  const incomingCount = requests.filter((request) => request.status === "pending" && request.recipientId === currentUserId).length;
  const accepted = requests.filter((request) => request.status === "accepted");
  const pending = requests.filter((request) => request.status === "pending");

  return (
    <>
      <div className="page-intro">
        <div><p className="eyebrow">MEET THE SMART DAY COMMUNITY</p><h2>People & chat</h2><p className="page-description">Find people by name. Chat becomes available after they accept your request.</p></div>
      </div>

      <section className="surface-card chat-card">
        <div className="chat-tabs" role="tablist" aria-label="People and chat">
          <button type="button" role="tab" aria-selected={tab === "people"} className={tab === "people" ? "active" : ""} onClick={() => setTab("people")}><SmartIcon name="search" size={17} />Find people</button>
          <button type="button" role="tab" aria-selected={tab === "requests"} className={tab === "requests" ? "active" : ""} onClick={() => setTab("requests")}><SmartIcon name="user" size={17} />Requests{incomingCount > 0 && <span className="chat-count">{incomingCount}</span>}</button>
          <button type="button" role="tab" aria-selected={tab === "chats"} className={tab === "chats" ? "active" : ""} onClick={() => setTab("chats")}><SmartIcon name="message" size={17} />Chats{accepted.length > 0 && <span className="chat-count">{accepted.length}</span>}</button>
        </div>

        {error && <p className="chat-error" role="alert">{error}</p>}

        {tab === "people" && (
          <div className="chat-panel" role="tabpanel">
            <label className="chat-search">
              <SmartIcon name="search" size={18} />
              <input value={query} onChange={(event) => {
                const nextQuery = event.target.value;
                setQuery(nextQuery);
                setSearchError("");
                if (nextQuery.trim().length < 2) {
                  setProfiles([]);
                  setSearching(false);
                } else {
                  setSearching(true);
                }
              }} placeholder="Search people by name" aria-label="Search people by name" />
            </label>
            {searchError && <p className="chat-error" role="alert">{searchError}</p>}
            {query.trim().length < 2
              ? <p className="chat-empty">Enter at least 2 characters to search for profiles.</p>
              : searching
                ? <p className="chat-empty">Searching profiles…</p>
                : profiles.length
                  ? <div className="chat-people-list">{profiles.map((profile) => {
                    const relation = requests.find((request) =>
                      request.otherProfile.userId === profile.userId &&
                      (request.status === "accepted" || request.status === "pending")
                    );
                    const isIncoming = relation?.status === "pending" && relation.recipientId === currentUserId;
                    return (
                      <article key={profile.userId} className="chat-person">
                        <ProfileAvatar name={profile.displayName} preset={profile.avatarPreset} imageUrl={profile.avatarUrl} />
                        <div className="chat-person-details"><strong>{profile.displayName}</strong><p>{profile.about || "Smart Day community member"}</p></div>
                        {relation?.status === "accepted"
                          ? <button type="button" className="button button-secondary chat-action" onClick={() => { setActiveRequestId(relation.id); setTab("chats"); }}>Open chat</button>
                          : isIncoming
                            ? <button type="button" className="button button-secondary chat-action" onClick={() => setTab("requests")}>Review request</button>
                            : <button type="button" className="button button-primary chat-action" disabled={Boolean(relation) || busyId === profile.userId} onClick={() => void performRequest(profile)}>{relation ? "Request sent" : busyId === profile.userId ? "Sending…" : "Request chat"}</button>}
                      </article>
                    );
                  })}</div>
                  : <p className="chat-empty">No profiles found. Try another name.</p>}
          </div>
        )}

        {tab === "requests" && (
          <div className="chat-panel" role="tabpanel">
            {pending.length ? <div className="chat-people-list">{pending.map((request) => {
              const isIncoming = request.recipientId === currentUserId;
              return (
                <article key={request.id} className="chat-person">
                  <ProfileAvatar name={request.otherProfile.displayName} preset={request.otherProfile.avatarPreset} imageUrl={request.otherProfile.avatarUrl} />
                  <div className="chat-person-details"><strong>{request.otherProfile.displayName}</strong><p>{isIncoming ? "Would like to start a chat." : "Waiting for their response."}</p></div>
                  {isIncoming
                    ? <div className="chat-request-actions">
                      <button type="button" className="button button-primary chat-action" disabled={busyId === request.id} onClick={() => void respond(request, "accepted")}>Accept</button>
                      <button type="button" className="button button-quiet chat-action" disabled={busyId === request.id} onClick={() => void respond(request, "rejected")}>Reject</button>
                    </div>
                    : <span className="chat-request-state">Pending</span>}
                </article>
              );
            })}</div> : <p className="chat-empty">No pending chat requests.</p>}
          </div>
        )}

        {tab === "chats" && (
          <div className={`chat-panel chat-conversations${activeRequest ? " has-active-chat" : ""}`} role="tabpanel">
            <div className="chat-contact-list">
              {accepted.length ? accepted.map((request) => (
                <button type="button" key={request.id} className={`chat-contact${activeRequestId === request.id ? " selected" : ""}`} onClick={() => setActiveRequestId(request.id)}>
                  <ProfileAvatar name={request.otherProfile.displayName} preset={request.otherProfile.avatarPreset} imageUrl={request.otherProfile.avatarUrl} />
                  <span><strong>{request.otherProfile.displayName}</strong><small>Accepted chat</small></span>
                </button>
              )) : <p className="chat-empty">Accepted chats will appear here.</p>}
            </div>
            {activeRequest && <section className="chat-thread" aria-label={`Chat with ${activeRequest.otherProfile.displayName}`}>
              <header className="chat-thread-heading">
                <button type="button" className="chat-back" aria-label="Back to chats" onClick={() => setActiveRequestId("")}><SmartIcon name="chevron-left" size={18} /></button>
                <ProfileAvatar name={activeRequest.otherProfile.displayName} preset={activeRequest.otherProfile.avatarPreset} imageUrl={activeRequest.otherProfile.avatarUrl} />
                <div><strong>{activeRequest.otherProfile.displayName}</strong><span>Connected on Smart Day</span></div>
              </header>
              <div className="chat-message-list" aria-live="polite">
                {visibleMessages.length ? visibleMessages.map((message) => (
                  <div key={message.id} className={`chat-message${message.senderId === currentUserId ? " mine" : ""}`}>
                    {message.body && <p>{message.body}</p>}
                    {message.attachmentUrl && message.attachmentType?.startsWith("audio/") && (
                      <audio className="chat-voice-player" controls preload="metadata" src={message.attachmentUrl} />
                    )}
                    {message.attachmentUrl && message.attachmentType?.startsWith("image/") && (
                      <a className="chat-image-link" href={message.attachmentUrl} target="_blank" rel="noreferrer">
                        <img className="chat-image-attachment" src={message.attachmentUrl} alt={message.attachmentName ?? "Image attachment"} loading="lazy" />
                      </a>
                    )}
                    {message.attachmentUrl && !message.attachmentType?.startsWith("audio/") && !message.attachmentType?.startsWith("image/") && (
                      <a className="chat-file-attachment" href={message.attachmentUrl} download={message.attachmentName ?? undefined} target="_blank" rel="noreferrer">
                        <SmartIcon name="folder" size={16} /><span>{message.attachmentName ?? "Download attachment"}</span>
                      </a>
                    )}
                    <time dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" })}</time>
                  </div>
                )) : <p className="chat-empty">No messages yet. Say hello to start the conversation.</p>}
                <div ref={threadEnd} />
              </div>
              <form className="chat-compose" onSubmit={(event) => void submitMessage(event)}>
                <input ref={attachmentInput} className="visually-hidden" type="file" onChange={(event) => void submitAttachment(event.target.files?.[0])} />
                <button type="button" className="chat-compose-tool" aria-label="Attach a file" title="Attach a file" disabled={sending || recording} onClick={() => attachmentInput.current?.click()}><SmartIcon name="folder" size={18} /></button>
                <button type="button" className={`chat-compose-tool${recording ? " recording" : ""}`} aria-label={recording ? "Stop and send voice message" : "Record voice message"} title={recording ? "Stop and send voice message" : "Record voice message"} disabled={sending} onClick={() => recording ? stopVoiceRecording() : void startVoiceRecording()}><SmartIcon name={recording ? "pause" : "mic"} size={18} /></button>
                <textarea value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Write a message…" aria-label="Write a message" maxLength={4000} rows={2} disabled={recording} />
                <button type="submit" className="button button-primary" disabled={sending || recording || !draft.trim()} aria-label={sending ? "Sending message" : "Send message"}><SmartIcon name="arrow-up" size={18} /><span>{sending ? "Sending…" : "Send"}</span></button>
              </form>
              <p className="chat-attachment-help">{recording ? "Recording… select stop to send your voice message." : "Attach files or record a voice message. Files up to 25 MB."}</p>
            </section>}
          </div>
        )}
      </section>
    </>
  );
}
