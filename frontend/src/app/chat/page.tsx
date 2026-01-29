"use client";

import { useEffect, useMemo, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "../providers";
import {
  ApiError,
  conversationsApi,
  messagesApi,
  usersApi,
  type InboxItem,
  type Message,
  type Contact
} from "../../lib/api-client";
import { getSocket } from "../../lib/socket-client";

function formatTime(iso?: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit"
  });
}

export default function ChatPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [inbox, setInbox] = useState<InboxItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [content, setContent] = useState("");
  const [loadingInbox, setLoadingInbox] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [dmUsername, setDmUsername] = useState("");
  const [groupTitle, setGroupTitle] = useState("");
  const [groupMembers, setGroupMembers] = useState("");
  const [conversationError, setConversationError] = useState<string | null>(
    null
  );
  const [inboxSearch, setInboxSearch] = useState("");
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [contactsSearch, setContactsSearch] = useState("");
  const [mode, setMode] = useState<"dm" | "group">("dm");
  const [selectedForGroup, setSelectedForGroup] = useState<string[]>([]);
  const socketRef = useRef<ReturnType<typeof getSocket> | null>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const [typingUsers, setTypingUsers] = useState<
    { userId: string; username: string }[]
  >([]);
  const [showAddMembers, setShowAddMembers] = useState(false);
  const [addMembersSelected, setAddMembersSelected] = useState<string[]>([]);
  const [addMembersSearch, setAddMembersSearch] = useState("");
  const [showMembers, setShowMembers] = useState(false);
  const [replyTo, setReplyTo] = useState<Message | null>(null);

  // redirect to login if not authenticated
  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login");
    }
  }, [authLoading, user, router]);

  const filteredInbox = useMemo(() => {
    if (!inboxSearch.trim()) return inbox;
    const q = inboxSearch.toLowerCase();
    return inbox.filter((item) => {
      const title =
        item.conversation.type === "GROUP"
          ? item.conversation.title ?? ""
          : item.conversation.members
              .map((m) => m.user.displayName || m.user.username)
              .join(" ");
      return title.toLowerCase().includes(q);
    });
  }, [inbox, inboxSearch]);

  const selectedConversation = useMemo(() => {
    return inbox.find((i) => i.conversationId === selectedId) ?? null;
  }, [inbox, selectedId]);

  const availableContactsForSelectedGroup = useMemo(() => {
    if (
      !selectedConversation ||
      selectedConversation.conversation.type !== "GROUP"
    ) {
      return [] as Contact[];
    }
    const memberIds = new Set(
      selectedConversation.conversation.members.map((m) => m.user.id),
    );
    return contacts.filter((c) => !memberIds.has(c.id));
  }, [contacts, selectedConversation]);

  async function refreshInbox() {
    setLoadingInbox(true);
    try {
      const data = await conversationsApi.listInbox();
      setInbox(data);
      if (!selectedId && data.length > 0) {
        setSelectedId(data[0].conversationId);
      }
    } catch (e) {
      // log, but don't block UI too hard
      console.error(e);
    } finally {
      setLoadingInbox(false);
    }
  }

  useEffect(() => {
    if (!user) return;
    void refreshInbox();

    // Load contacts sidebar
    (async () => {
      try {
        const data = await usersApi.listContacts();
        setContacts(data);
      } catch (e) {
        console.error(e);
      }
    })();

    // Setup websocket connection
    const socket = getSocket();
    socketRef.current = socket;

    socket.on("connect", () => {
      // eslint-disable-next-line no-console
      console.log("Socket connected", socket.id);
    });

    socket.on("message.created", (msg: Message) => {
      setMessages((prev) =>
        msg.conversationId === selectedId ? [msg, ...prev] : prev
      );
      // refresh inbox counts/time
      void refreshInbox();
    });

    socket.on("conversation.created", (conv: InboxItem["conversation"]) => {
      // Khi có cuộc hội thoại mới, reload inbox
      void refreshInbox();
      // nếu creator là mình và chưa có selectedId thì auto chọn
      if (!selectedId) {
        setSelectedId(conv.id);
      }
    });

    socket.on(
      "typing",
      (payload: { conversationId: string; userId: string; username: string; isTyping: boolean }) => {
        // chỉ quan tâm tới cuộc trò chuyện đang mở
        if (payload.conversationId !== selectedId || payload.userId === user?.id)
          return;

        setTypingUsers((prev) => {
          const exists = prev.some((u) => u.userId === payload.userId);
          if (payload.isTyping) {
            if (exists) return prev;
            return [...prev, { userId: payload.userId, username: payload.username }];
          }
          // stop typing
          return prev.filter((u) => u.userId !== payload.userId);
        });
      },
    );

    return () => {
      socket.off("message.created");
      socket.off("typing");
      socket.off("conversation.created");
    };
  }, [user, selectedId]);

  async function loadMessages(conversationId: string) {
    setLoadingMessages(true);
    try {
      const res = await messagesApi.listMessages(conversationId, {
        limit: 30
      });
      setMessages(res.items);
      setNextCursor(res.nextCursor);
      if (res.items.length > 0) {
        const latest = res.items[0];
        await messagesApi.markAsRead(conversationId, latest.id);
        void refreshInbox();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingMessages(false);
    }
  }

  useEffect(() => {
    if (!selectedId) return;
    void loadMessages(selectedId);

    const socket = socketRef.current ?? getSocket();
    socketRef.current = socket;
    socket.emit("join_conversation", { conversationId: selectedId });

    return () => {
      socket.emit("leave_conversation", { conversationId: selectedId });
    };
  }, [selectedId]);

  // Reset state liên quan đến popup thêm thành viên khi đổi cuộc hội thoại
  useEffect(() => {
    setShowAddMembers(false);
    setShowMembers(false);
    setAddMembersSelected([]);
    setAddMembersSearch("");
  }, [selectedId]);

  async function handleSend() {
    if (!selectedId || !content.trim()) return;
    setSending(true);
    setSendError(null);
    try {
      const socket = socketRef.current ?? getSocket();
      socketRef.current = socket;
      socket.emit("send_message", {
        conversationId: selectedId,
        content: content.trim(),
        replyToMessageId: replyTo?.id
      });
      setContent("");
      setReplyTo(null);
      // khi gửi xong thì chắc chắn không còn "đang nhập"
      socket.emit("typing", { conversationId: selectedId, isTyping: false });
    } catch (e) {
      const err = e as unknown;
      if (err instanceof ApiError) setSendError(err.message);
      else setSendError("Gửi tin nhắn thất bại.");
    } finally {
      setSending(false);
    }
  }

  async function handleLoadMore() {
    if (!selectedId || !nextCursor) return;
    try {
      const res = await messagesApi.listMessages(selectedId, {
        cursor: nextCursor,
        limit: 30
      });
      setMessages((prev) => [...prev, ...res.items]);
      setNextCursor(res.nextCursor);
    } catch (e) {
      console.error(e);
    }
  }

  async function handleCreateDm() {
    if (!dmUsername.trim()) return;
    setConversationError(null);
    try {
      const conv = await conversationsApi.createDm(dmUsername.trim());
      await refreshInbox();
      setSelectedId(conv.id);
      setDmUsername("");
    } catch (e) {
      const err = e as unknown;
      if (err instanceof ApiError) setConversationError(err.message);
      else setConversationError("Tạo DM thất bại.");
    }
  }

  async function handleCreateGroup() {
    if (!groupTitle.trim() || !groupMembers.trim()) return;
    setConversationError(null);
    const members = groupMembers
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((username) => ({ username }));

    try {
      const conv = await conversationsApi.createGroup({
        title: groupTitle.trim(),
        members
      });
      await refreshInbox();
      setSelectedId(conv.id);
      setGroupTitle("");
      setGroupMembers("");
    } catch (e) {
      const err = e as unknown;
      if (err instanceof ApiError) setConversationError(err.message);
      else setConversationError("Tạo group thất bại.");
    }
  }

  if (!user && authLoading) {
    return <div>Đang tải...</div>;
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col gap-4">
      <header className="flex-shrink-0 flex items-center justify-between rounded-2xl border border-slate-800/70 bg-slate-900/80 px-4 py-3 shadow-sm">
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-300">
            Hộp thoại
          </h2>
          <p className="text-xs text-slate-500">
            DM &amp; group chat, cập nhật realtime qua API REST.
          </p>
        </div>
        {user && (
          <div className="flex items-center gap-3 rounded-full bg-slate-800/80 px-3 py-1.5 text-xs text-slate-200">
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-sky-500/80 text-[11px] font-semibold text-white">
              {user.username.slice(0, 2).toUpperCase()}
            </div>
            <div className="leading-tight">
              <div className="font-medium">{user.username}</div>
              <div className="text-[11px] text-slate-400">Đang trực tuyến</div>
            </div>
          </div>
        )}
      </header>
      <div className="flex min-h-0 flex-1 gap-4 overflow-hidden">
      {/* Left: inbox & create conversation */}
      <section className="flex min-h-0 w-80 flex-col rounded-2xl border border-slate-800/70 bg-slate-900/80 shadow-sm">
        <div className="flex-shrink-0 space-y-2 border-b border-slate-800 px-3 pb-3 pt-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
              Inbox
            </h2>
            <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
              {inbox.length}
            </span>
          </div>
          <div className="flex items-center gap-2 rounded-full bg-slate-900 px-2 py-1.5 text-xs text-slate-400 ring-1 ring-slate-800">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-3.5 w-3.5 text-slate-500"
            >
              <path
                d="M11 4a7 7 0 0 1 5.657 11.157l3.092 3.092a1 1 0 0 1-1.414 1.414l-3.092-3.092A7 7 0 1 1 11 4Zm0 2a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z"
                fill="currentColor"
              />
            </svg>
            <input
              value={inboxSearch}
              onChange={(e) => setInboxSearch(e.target.value)}
              placeholder="Tìm kiếm cuộc hội thoại"
              className="w-full bg-transparent text-xs text-slate-100 outline-none placeholder:text-slate-500"
            />
          </div>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto overflow-x-hidden">
            {loadingInbox ? (
              <div className="p-3 text-sm text-slate-400">Đang tải inbox...</div>
            ) : filteredInbox.length === 0 ? (
              <div className="p-3 text-sm text-slate-400">
                Chưa có cuộc hội thoại nào.
              </div>
            ) : (
              <ul className="w-full divide-y divide-slate-800/70 text-sm">
              {filteredInbox.map((item) => {
                const isActive = item.conversationId === selectedId;
                const otherMembers =
                  item.conversation.type === "DM"
                    ? item.conversation.members.filter(
                        (m) => m.user.username !== user?.username
                      )
                    : item.conversation.members;

                const title =
                  item.conversation.type === "GROUP"
                    ? item.conversation.title ?? "Group"
                    : otherMembers[0]?.user.displayName ||
                      otherMembers[0]?.user.username ||
                      "DM";

                return (
                  <li key={item.conversationId}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(item.conversationId)}
                      className={`flex w-full items-start justify-between gap-2 px-3 py-2 text-left transition ${
                        isActive
                          ? "bg-slate-800/90"
                          : "hover:bg-slate-800/70"
                      }`}
                    >
                      <div>
                        <div className="text-sm font-medium text-slate-100">
                          {title}
                        </div>
                        <div className="text-xs text-slate-400">
                          {item.conversation.lastMessage
                            ? item.conversation.lastMessage.content
                            : "Chưa có tin nhắn"}
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <span className="text-[10px] text-slate-500">
                          {formatTime(
                            item.conversation.lastMessage?.createdAt
                          )}
                        </span>
                        {item.unreadCount > 0 && (
                          <span className="inline-flex min-w-[1.5rem] justify-center rounded-full bg-sky-600 px-1 text-[10px] font-semibold text-white">
                            {item.unreadCount}
                          </span>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
              </ul>
            )}
          </div>
        </div>
        <div className="flex-shrink-0 space-y-2 border-t border-slate-800/70 bg-slate-950/40 p-3 text-xs">
          <div className="flex items-center justify-between pb-1">
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              Cuộc trò chuyện mới
            </span>
            <div className="inline-flex rounded-full bg-slate-900 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setMode("dm")}
                className={`px-2 py-0.5 rounded-full ${
                  mode === "dm"
                    ? "bg-slate-800 text-sky-300"
                    : "text-slate-400"
                }`}
              >
                DM
              </button>
              <button
                type="button"
                onClick={() => setMode("group")}
                className={`px-2 py-0.5 rounded-full ${
                  mode === "group"
                    ? "bg-slate-800 text-violet-300"
                    : "text-slate-400"
                }`}
              >
                Group
              </button>
            </div>
          </div>

          {mode === "dm" ? (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 rounded-full bg-slate-900 px-2 py-1.5 text-[11px] text-slate-400 ring-1 ring-slate-800">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-3.5 w-3.5 text-slate-500"
                >
                  <path
                    d="M11 4a7 7 0 0 1 5.657 11.157l3.092 3.092a1 1 0 0 1-1.414 1.414l-3.092-3.092A7 7 0 1 1 11 4Zm0 2a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z"
                    fill="currentColor"
                  />
                </svg>
                <input
                  value={contactsSearch}
                  onChange={(e) => setContactsSearch(e.target.value)}
                  placeholder="Tìm người để nhắn"
                  className="w-full bg-transparent text-[11px] text-slate-100 outline-none placeholder:text-slate-500"
                />
              </div>
              <div className="max-h-40 space-y-1 overflow-y-auto pr-0.5">
                {contacts
                  .filter((c) => {
                    if (!contactsSearch.trim()) return true;
                    const q = contactsSearch.toLowerCase();
                    return (
                      c.username.toLowerCase().includes(q) ||
                      (c.displayName ?? "")
                        .toLowerCase()
                        .includes(q)
                    );
                  })
                  .map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={async () => {
                        try {
                          const conv = await conversationsApi.createDm(
                            c.username
                          );
                          await refreshInbox();
                          setSelectedId(conv.id);
                          setContactsSearch("");
                        } catch (e) {
                          const err = e as unknown;
                          if (err instanceof ApiError) {
                            setConversationError(err.message);
                          } else {
                            setConversationError("Không thể tạo DM.");
                          }
                        }
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-slate-800/70"
                    >
                      <div className="flex items-center gap-2">
                        <div className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-700 text-[10px] font-semibold text-slate-100">
                          {c.displayName?.[0]?.toUpperCase() ??
                            c.username[0]?.toUpperCase()}
                        </div>
                        <div className="leading-tight">
                          <div className="font-medium">
                            {c.displayName || c.username}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            @{c.username}
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] text-sky-400">
                        Nhắn
                      </span>
                    </button>
                  ))}
                {contacts.length === 0 && (
                  <p className="px-1 text-[11px] text-slate-500">
                    Chưa có user nào khác.
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <input
                value={groupTitle}
                onChange={(e) => setGroupTitle(e.target.value)}
                placeholder="Tiêu đề group"
                className="w-full rounded-lg border border-slate-800 bg-slate-950/80 px-2.5 py-1.5 text-[11px] text-slate-100 outline-none placeholder:text-slate-500 focus:border-violet-500 focus:ring-1 focus:ring-violet-500/40"
              />
              <div className="max-h-32 space-y-1 overflow-y-auto pr-0.5">
                {contacts.map((c) => {
                  const checked = selectedForGroup.includes(c.id);
                  return (
                    <label
                      key={c.id}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-[11px] text-slate-200 hover:bg-slate-800/70"
                    >
                      <div className="flex items-center gap-2">
                        <div className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-700 text-[10px] font-semibold text-slate-100">
                          {c.displayName?.[0]?.toUpperCase() ??
                            c.username[0]?.toUpperCase()}
                        </div>
                        <span>{c.displayName || c.username}</span>
                      </div>
                      <input
                        type="checkbox"
                        className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-900 text-violet-500 focus:ring-0"
                        checked={checked}
                        onChange={() => {
                          setSelectedForGroup((prev) =>
                            checked
                              ? prev.filter((id) => id !== c.id)
                              : [...prev, c.id]
                          );
                        }}
                      />
                    </label>
                  );
                })}
                {contacts.length === 0 && (
                  <p className="px-1 text-[11px] text-slate-500">
                    Chưa có user nào khác để thêm.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={async () => {
                  if (!groupTitle.trim() || selectedForGroup.length === 0) {
                    return;
                  }
                  try {
                    const members = contacts
                      .filter((c) => selectedForGroup.includes(c.id))
                      .map((c) => ({ username: c.username }));
                    const conv = await conversationsApi.createGroup({
                      title: groupTitle.trim(),
                      members
                    });
                    await refreshInbox();
                    setSelectedId(conv.id);
                    setGroupTitle("");
                    setSelectedForGroup([]);
                  } catch (e) {
                    const err = e as unknown;
                    if (err instanceof ApiError) {
                      setConversationError(err.message);
                    } else {
                      setConversationError("Không thể tạo group.");
                    }
                  }
                }}
                disabled={!groupTitle.trim() || selectedForGroup.length === 0}
                className="w-full rounded-lg bg-gradient-to-r from-violet-500 to-sky-500 px-3 py-1.5 text-[11px] font-semibold text-white shadow-sm transition hover:from-violet-400 hover:to-sky-400 disabled:opacity-50"
              >
                Tạo group với {selectedForGroup.length} người
              </button>
            </div>
          )}
          {conversationError && (
            <p className="text-xs text-red-400">{conversationError}</p>
          )}
        </div>
      </section>

      {/* Right: messages */}
      <section className="flex min-h-0 min-w-0 flex-1 flex-col rounded-2xl border border-slate-800/70 bg-slate-900/80 shadow-sm">
        <div className="flex-shrink-0 border-b border-slate-800 p-3">
          {selectedConversation ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-semibold text-slate-100">
                  {selectedConversation.conversation.type === "GROUP"
                    ? selectedConversation.conversation.title ?? "Group"
                    : selectedConversation.conversation.members.find(
                        (m) => m.user.username !== user?.username
                      )?.user.displayName ??
                      selectedConversation.conversation.members.find(
                        (m) => m.user.username !== user?.username
                      )?.user.username ??
                      "DM"}
                </div>
                {selectedConversation.conversation.type === "GROUP" && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowMembers((v) => !v)}
                      className="rounded-full border border-slate-700 px-2 py-0.5 text-[11px] text-slate-200 hover:bg-slate-800"
                    >
                      Thành viên
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAddMembers((v) => !v)}
                      className="rounded-full border border-slate-700 px-2 py-0.5 text-[11px] text-slate-200 hover:bg-slate-800"
                    >
                      Thêm thành viên
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!selectedId) return;
                        try {
                          await conversationsApi.leave(selectedId);
                          await refreshInbox();
                          setSelectedId(null);
                        } catch (e) {
                          const err = e as unknown;
                          if (err instanceof ApiError) {
                            setConversationError(err.message);
                          } else {
                            setConversationError("Không thể rời nhóm.");
                          }
                        }
                      }}
                      className="rounded-full border border-slate-700 px-2 py-0.5 text-[11px] text-slate-300 hover:bg-slate-800"
                    >
                      Rời nhóm
                    </button>
                  </div>
                )}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {selectedConversation.conversation.type}
              </div>
              {selectedConversation.conversation.type === "GROUP" &&
                showMembers && (
                  <div className="mt-2 rounded-xl border border-slate-800 bg-slate-900/80 p-2 text-xs">
                    <div className="mb-1 flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-slate-300">
                        Thành viên
                      </span>
                      <button
                        type="button"
                        className="text-[11px] text-slate-400 hover:text-slate-200"
                        onClick={() => setShowMembers(false)}
                      >
                        Đóng
                      </button>
                    </div>
                    <ul className="max-h-28 space-y-1 overflow-y-auto pr-1">
                      {selectedConversation.conversation.members.map((m) => {
                        const isMe = m.user.username === user?.username;
                        const canKick =
                          !isMe &&
                          (selectedConversation.role === "OWNER" ||
                            (selectedConversation.role === "ADMIN" &&
                              m.role === "MEMBER"));
                        return (
                          <li
                            key={m.user.id}
                            className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 hover:bg-slate-800/70"
                          >
                            <div className="flex items-center gap-2">
                              <div className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-700 text-[10px] font-semibold text-slate-100">
                                {m.user.displayName?.[0]?.toUpperCase() ??
                                  m.user.username[0]?.toUpperCase()}
                              </div>
                              <div className="leading-tight">
                                <div className="text-[11px] text-slate-100">
                                  {m.user.displayName || m.user.username}
                                  {isMe && (
                                    <span className="ml-1 text-[10px] text-sky-400">
                                      (Bạn)
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-slate-500">
                                  {m.role}
                                </div>
                              </div>
                            </div>
                            {canKick && (
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!selectedId) return;
                                  try {
                                    await conversationsApi.kickMembers(
                                      selectedId,
                                      [m.user.username]
                                    );
                                    await refreshInbox();
                                  } catch (e) {
                                    const err = e as unknown;
                                    if (err instanceof ApiError) {
                                      setConversationError(err.message);
                                    } else {
                                      setConversationError(
                                        "Không thể kick thành viên này."
                                      );
                                    }
                                  }
                                }}
                                className="rounded-full border border-red-500/70 px-2 py-0.5 text-[10px] text-red-300 hover:bg-red-500/10"
                              >
                                Kick
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
            </>
          ) : (
            <div className="text-sm text-slate-400">
              Chọn một cuộc hội thoại ở bên trái.
            </div>
          )}
        </div>

        {selectedConversation?.conversation.type === "GROUP" && showAddMembers && (
          <div className="flex-shrink-0 border-b border-slate-800 bg-slate-900/80 px-3 py-2 text-xs">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-300">
                Thêm thành viên vào nhóm
              </span>
              <button
                type="button"
                className="text-[11px] text-slate-400 hover:text-slate-200"
                onClick={() => {
                  setShowAddMembers(false);
                  setAddMembersSelected([]);
                  setAddMembersSearch("");
                }}
              >
                Đóng
              </button>
            </div>
            <div className="mb-2 flex items-center gap-2 rounded-full bg-slate-950 px-2 py-1.5 text-[11px] text-slate-400 ring-1 ring-slate-800">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-3.5 w-3.5 text-slate-500"
              >
                <path
                  d="M11 4a7 7 0 0 1 5.657 11.157l3.092 3.092a1 1 0 0 1-1.414 1.414l-3.092-3.092A7 7 0 1 1 11 4Zm0 2a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z"
                  fill="currentColor"
                />
              </svg>
              <input
                value={addMembersSearch}
                onChange={(e) => setAddMembersSearch(e.target.value)}
                placeholder="Tìm user để thêm vào nhóm"
                className="w-full bg-transparent text-[11px] text-slate-100 outline-none placeholder:text-slate-500"
              />
            </div>
            <div className="max-h-32 space-y-1 overflow-y-auto pr-1">
              {availableContactsForSelectedGroup
                .filter((c) => {
                  if (!addMembersSearch.trim()) return true;
                  const q = addMembersSearch.toLowerCase();
                  return (
                    c.username.toLowerCase().includes(q) ||
                    (c.displayName ?? "").toLowerCase().includes(q)
                  );
                })
                .map((c) => {
                  const checked = addMembersSelected.includes(c.id);
                  return (
                    <label
                      key={c.id}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-[11px] text-slate-200 hover:bg-slate-800/70"
                    >
                      <div className="flex items-center gap-2">
                        <div className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-700 text-[10px] font-semibold text-slate-100">
                          {c.displayName?.[0]?.toUpperCase() ??
                            c.username[0]?.toUpperCase()}
                        </div>
                        <span>{c.displayName || c.username}</span>
                      </div>
                      <input
                        type="checkbox"
                        className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-900 text-sky-500 focus:ring-0"
                        checked={checked}
                        onChange={() => {
                          setAddMembersSelected((prev) =>
                            checked
                              ? prev.filter((id) => id !== c.id)
                              : [...prev, c.id]
                          );
                        }}
                      />
                    </label>
                  );
                })}
              {availableContactsForSelectedGroup.length === 0 && (
                <p className="px-1 text-[11px] text-slate-500">
                  Tất cả user đã ở trong nhóm hoặc không còn user nào khác.
                </p>
              )}
            </div>
            <button
              type="button"
              disabled={!addMembersSelected.length || !selectedConversation}
              onClick={async () => {
                if (!selectedId || !addMembersSelected.length) return;
                try {
                  const selectedContacts = contacts.filter((c) =>
                    addMembersSelected.includes(c.id)
                  );
                  await conversationsApi.addMembers(
                    selectedId,
                    selectedContacts.map((c) => c.username),
                    "MEMBER"
                  );
                  setShowAddMembers(false);
                  setAddMembersSelected([]);
                  setAddMembersSearch("");
                  void refreshInbox();
                } catch (e) {
                  const err = e as unknown;
                  if (err instanceof ApiError) {
                    setConversationError(err.message);
                  } else {
                    setConversationError("Không thể thêm thành viên mới.");
                  }
                }
              }}
              className="mt-2 w-full rounded-lg bg-sky-600 px-3 py-1.5 text-[11px] font-semibold text-white shadow-sm transition hover:bg-sky-500 disabled:opacity-50"
            >
              Thêm {addMembersSelected.length} thành viên
            </button>
          </div>
        )}

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-2">
            {loadingMessages && (
              <div className="text-sm text-slate-400">
                Đang tải tin nhắn...
              </div>
            )}
            {!loadingMessages && messages.length === 0 && (
              <div className="text-sm text-slate-400">
                Chưa có tin nhắn nào.
              </div>
            )}
            {nextCursor && messages.length > 0 && (
              <div className="mb-2 flex justify-center">
                <button
                  type="button"
                  onClick={handleLoadMore}
                  className="rounded border border-slate-700 px-3 py-1 text-xs text-slate-200 hover:bg-slate-800"
                >
                  Tải thêm
                </button>
              </div>
            )}
            <div className="flex flex-col-reverse gap-2">
              {messages.map((m) => {
                const isMine = m.sender.username === user?.username;
                const replied =
                  m.replyToMessageId &&
                  messages.find((mm) => mm.id === m.replyToMessageId);
                return (
                  <div
                    key={m.id}
                    className={`group flex w-full items-start ${
                      isMine ? "justify-end" : "justify-start"
                    }`}
                  >
                    <div
                      className={`relative max-w-[70%] rounded-lg px-3 py-2 text-sm ${
                        isMine
                          ? "bg-sky-600 text-white"
                          : "bg-slate-800 text-slate-100"
                      }`}
                    >
                      {!isMine && (
                        <div className="mb-0.5 text-xs font-semibold text-slate-300">
                          {m.sender.displayName || m.sender.username}
                        </div>
                      )}
                      {replied && (
                        <div className="mb-1 rounded border border-slate-700 bg-slate-900/70 px-2 py-1 text-[11px]">
                          <div className="text-[10px] text-slate-400">
                            Trả lời{" "}
                            {replied.sender.displayName ||
                              replied.sender.username}
                          </div>
                          <div className="truncate text-[11px] text-slate-200">
                            {replied.content}
                          </div>
                        </div>
                      )}
                      <div>{m.content}</div>
                      <div className="mt-1 text-right text-[10px] opacity-70">
                        {formatTime(m.createdAt)}
                      </div>
                    </div>

                    {/* Zalo-style reply button (") on the right */}
                    <button
                      type="button"
                      aria-label="Trả lời tin nhắn"
                      onClick={() => setReplyTo(m)}
                      className="ml-2 inline-flex h-7 w-7 items-center justify-center rounded-full border border-slate-700/60 bg-slate-950/40 text-slate-200 opacity-0 shadow-sm transition hover:bg-slate-900 group-hover:opacity-100"
                      title="Trả lời"
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        className="h-4 w-4"
                      >
                        <path
                          fill="currentColor"
                          d="M7.2 6.5c-1.7 0-3.1 1.4-3.1 3.1v2.2c0 1.7 1.4 3.1 3.1 3.1h1.4v1.9c0 .5.6.8 1 .5l3.1-2.4h3.1c1.7 0 3.1-1.4 3.1-3.1V9.6c0-1.7-1.4-3.1-3.1-3.1H7.2Zm0 2h8.6c.6 0 1.1.5 1.1 1.1v2.2c0 .6-.5 1.1-1.1 1.1h-3.8c-.2 0-.4.1-.6.2l-1.9 1.5v-.9c0-.4-.3-.8-.8-.8H7.2c-.6 0-1.1-.5-1.1-1.1V9.6c0-.6.5-1.1 1.1-1.1Z"
                        />
                      </svg>
                    </button>
                  </div>
                );
              })}
            </div>
            {typingUsers.length > 0 && (
              <div className="mt-3 text-[11px] italic text-slate-400">
                {typingUsers.length === 1
                  ? `${typingUsers[0]?.username} đang nhập...`
                  : "Nhiều người đang nhập..."}
              </div>
            )}
          </div>
        </div>

        <div className="flex-shrink-0 border-t border-slate-800 p-3">
          {replyTo && (
            <div className="mb-2 flex items-center justify-between rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-2 text-xs">
              <div className="mr-2 min-w-0">
                <div className="text-[11px] font-semibold text-slate-300">
                  Đang trả lời{" "}
                  {replyTo.sender.displayName || replyTo.sender.username}
                </div>
                <div className="truncate text-[11px] text-slate-400">
                  {replyTo.content}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReplyTo(null)}
                className="ml-2 text-xs text-slate-400 hover:text-slate-200"
              >
                Huỷ
              </button>
            </div>
          )}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
          >
            <input
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                if (!selectedId) return;
                const socket = socketRef.current ?? getSocket();
                socketRef.current = socket;
                socket.emit("typing", {
                  conversationId: selectedId,
                  isTyping: true,
                });
                if (typingTimeoutRef.current) {
                  clearTimeout(typingTimeoutRef.current);
                }
                typingTimeoutRef.current = setTimeout(() => {
                  socket.emit("typing", {
                    conversationId: selectedId,
                    isTyping: false,
                  });
                }, 2000);
              }}
              placeholder={
                selectedConversation
                  ? "Nhập tin nhắn..."
                  : "Chọn cuộc hội thoại trước"
              }
              disabled={!selectedConversation || sending}
              className="flex-1 rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-sky-500 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!selectedConversation || sending || !content.trim()}
              className="rounded bg-sky-600 px-3 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-60"
            >
              Gửi
            </button>
          </form>
          {sendError && (
            <p className="mt-1 text-xs text-red-400">{sendError}</p>
          )}
        </div>
      </section>
      </div>
    </div>
  );
}

