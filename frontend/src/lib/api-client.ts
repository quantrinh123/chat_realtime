const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3000";

export type ApiErrorShape = {
  status: number;
  message: string;
};

export class ApiError extends Error {
  status: number;

  constructor({ status, message }: ApiErrorShape) {
    super(message);
    this.status = status;
  }
}

function getAccessToken() {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem("accessToken");
}

export async function apiFetch<TResponse>(
  path: string,
  init?: RequestInit
): Promise<TResponse> {
  const url = `${API_BASE_URL}${path}`;

  const token = getAccessToken();

  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {})
    }
  });

  if (!res.ok) {
    let message = `API error ${res.status}`;
    try {
      const body = await res.json();
      message = body.message ?? message;
    } catch {
      // ignore JSON parse errors and fall back to status text
      message = res.statusText || message;
    }

    throw new ApiError({ status: res.status, message });
  }

  // 204 No Content
  if (res.status === 204) {
    return undefined as TResponse;
  }

  return (await res.json()) as TResponse;
}

// ---- Auth & feature-specific helpers -------------------------

export type AuthUser = {
  id: string;
  username: string;
  displayName?: string | null;
  avatarUrl?: string | null;
};

export type AuthResponse = {
  user: AuthUser;
  accessToken: string;
};

export const authApi = {
  async login(input: { username: string; password: string }) {
    const res = await apiFetch<AuthResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify(input)
    });

    if (typeof window !== "undefined") {
      window.localStorage.setItem("accessToken", res.accessToken);
    }

    return res;
  },

  async register(input: {
    username: string;
    password: string;
    displayName?: string;
  }) {
    const res = await apiFetch<AuthResponse>("/auth/register", {
      method: "POST",
      body: JSON.stringify(input)
    });

    if (typeof window !== "undefined") {
      window.localStorage.setItem("accessToken", res.accessToken);
    }

    return res;
  },

  async me() {
    return apiFetch<{ userId: string; username: string }>("/auth/me", {
      method: "GET"
    });
  },

  logout() {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem("accessToken");
    }
  }
};

export type InboxItem = {
  conversationId: string;
  role: string;
  lastReadAt: string | null;
  unreadCount: number;
  conversation: {
    id: string;
    type: "DM" | "GROUP";
    title: string | null;
    lastMessageAt: string | null;
    lastMessage: {
      id: string;
      content: string;
      createdAt: string;
      senderId: string;
    } | null;
    members: {
      userId: string;
      role: string;
      user: AuthUser;
    }[];
  };
};

export type Message = {
  id: string;
  conversationId: string;
  senderId: string;
  content: string;
  createdAt: string;
  replyToMessageId?: string | null;
  // replyToMessage will được suy ra ở FE từ danh sách messages hiện tại (nếu cần)
  sender: AuthUser;
};

export type Contact = AuthUser;

export const usersApi = {
  listContacts() {
    return apiFetch<Contact[]>("/users/contacts", { method: "GET" });
  }
};

export const conversationsApi = {
  listInbox() {
    return apiFetch<InboxItem[]>("/conversations/inbox", { method: "GET" });
  },

  createDm(username: string) {
    return apiFetch<InboxItem["conversation"]>("/conversations/dm", {
      method: "POST",
      body: JSON.stringify({ username })
    });
  },

  createGroup(input: {
    title: string;
    members: { username: string; role?: string }[];
  }) {
    return apiFetch<InboxItem["conversation"]>("/conversations/group", {
      method: "POST",
      body: JSON.stringify(input)
    });
  },

  leave(conversationId: string) {
    return apiFetch<void>(`/conversations/${conversationId}/leave`, {
      method: "PATCH"
    });
  },

  addMembers(conversationId: string, usernames: string[], defaultRole?: string) {
    return apiFetch<InboxItem["conversation"]>(
      `/conversations/${conversationId}/members`,
      {
        method: "POST",
        body: JSON.stringify({ usernames, defaultRole })
      }
    );
  },

  kickMembers(conversationId: string, usernames: string[]) {
    return apiFetch<InboxItem["conversation"]>(
      `/conversations/${conversationId}/members/kick`,
      {
        method: "PATCH",
        body: JSON.stringify({ usernames })
      }
    );
  }
};

export const messagesApi = {
  async sendMessage(
    conversationId: string,
    input: { content: string; clientMsgId?: string; replyToMessageId?: string }
  ) {
    return apiFetch<Message>(
      `/conversations/${conversationId}/messages`,
      {
        method: "POST",
        body: JSON.stringify(input)
      }
    );
  },

  async listMessages(conversationId: string, opts?: { cursor?: string; limit?: number }) {
    const params = new URLSearchParams();
    if (opts?.cursor) params.set("cursor", opts.cursor);
    if (opts?.limit) params.set("limit", String(opts.limit));

    const qs = params.toString();
    const path = `/conversations/${conversationId}/messages${qs ? `?${qs}` : ""}`;

    return apiFetch<{ items: Message[]; nextCursor: string | null }>(path, {
      method: "GET"
    });
  },

  async markAsRead(conversationId: string, messageId: string) {
    return apiFetch<void>(
      `/conversations/${conversationId}/messages/read`,
      {
        method: "PATCH",
        body: JSON.stringify({ messageId })
      }
    );
  }
};

