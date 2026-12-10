import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import ProfileAvatar from "../components/ProfileAvatar";
import { SmartIcon } from "../components/SmartIcon";
import {
  getCloudSession,
  loadChatMessages,
  loadChatRequests,
  searchPublicProfiles,
  sendChatMessage,
  sendChatRequest,
  respondToChatRequest,
  type ChatMessage,
  type ChatRequest,
  type PublicProfile,
} from "../lib/cloudApi";

type ChatTab = "people" | "requests" | "chats";

export default function ChatPage() {
  const [tab, setTab] = useState<ChatTab>("people");
  const [query, setQuery] = useState("");
  const [profiles, setProfiles] = useState<PublicProfile[]>([]);
  const [requests, setRequests] = useState<ChatRequest[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messagesRequestId, setMessagesRequestId] = useState("");
  const [activeRequestId, setActiveRequestId] = useState("");
  const [draft, setDraft] = useState("");
  const [searching, setSearching] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [searchError, setSearchError] = useState("");
  const threadEnd = useRef<HTMLDivElement>(null);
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
  }, [activeRequestId]);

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
                    <p>{message.body}</p>
                    <time dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" })}</time>
                  </div>
                )) : <p className="chat-empty">No messages yet. Say hello to start the conversation.</p>}
                <div ref={threadEnd} />
              </div>
              <form className="chat-compose" onSubmit={(event) => void submitMessage(event)}>
                <textarea value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Write a message…" aria-label="Write a message" maxLength={4000} rows={2} />
                <button type="submit" className="button button-primary" disabled={sending || !draft.trim()} aria-label={sending ? "Sending message" : "Send message"}><SmartIcon name="arrow-up" size={18} /><span>{sending ? "Sending…" : "Send"}</span></button>
              </form>
            </section>}
          </div>
        )}
      </section>
    </>
  );
}
