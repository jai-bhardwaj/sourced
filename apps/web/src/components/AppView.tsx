"use client";

import { Btn } from "./ax";
import { Hello, Starters } from "./Welcome";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { FILE_TYPES_PHRASE } from "@/lib/api";
import { reducedMotionNow } from "@/lib/motion";
import { scopeInfo, scopeItems } from "@/lib/scope";
import { matchCommands, type SlashCommand, slashQuery } from "@/lib/slash";
import { sx } from "@/lib/sx";
import type { Chat, DocumentInfo, Features, Folder, Message, Scope, Usage, User, ChatPage } from "@/lib/types";
import { MoveSheet, OverviewDialog } from "./Dialogs";
import { HistoryMenu, type HistoryInitial } from "./HistoryMenu";
import { ChatIcon, ChevronIcon, ClockIcon, ComposeIcon, FilesTabIcon, PlusIcon, SendIcon, SidebarIcon, UploadIcon } from "./icons";
import { type AnswerScope, MessageView, ScopeDivider, Thinking } from "./MessageView";
import { AvatarButton, initialOf, PhoneHeader } from "./PhoneHeader";
import { ScopeMenu } from "./ScopeMenu";
import { SLASH_LIST_ID, SlashMenu } from "./SlashMenu";
import { SettingsView } from "./Settings";
import { type BatchView, type FolderSuggestionView, Sidebar, type UploadItem } from "./Sidebar";
import { SourceViewer } from "./SourceViewer";
import { PopMenu, type PopItem, popPosition, type PopPos, shortWait } from "./ui";

function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(query);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
/** Under 768 px: the Files and Chat tabs, bottom sheets. */
export const useIsPhone = () => useMediaQuery("(max-width: 767px)");
/** 1200 px and up: the source viewer is a third column beside the chat. */
const useIsWide = () => useMediaQuery("(min-width: 1200px)");
/** 1280 px and up: an answer and its source fit side by side, so the source opens by itself. */
const useIsRoomy = () => useMediaQuery("(min-width: 1280px)");

export type ThreadItem = { kind: "message"; message: Message } | { kind: "divider"; id: string; text: string; dot: React.CSSProperties };

export const STAGES = ["Searching your documents", "Reading the best passages", "Checking every quote against the file"];
export const SAMPLE_CONTRACT = "northwind-msa.pdf";

type Menu =
  | { kind: "file"; doc: DocumentInfo; pos: PopPos }
  | { kind: "folder"; folder: Folder; pos: PopPos }
  | { kind: "account"; pos: PopPos }
  /** Phones: the Files tab's add button (Upload files, Upload a folder, New folder). */
  | { kind: "add"; pos: PopPos };

/** UI state a fixture can open, for the /states page. */
export interface AppViewInitial {
  sideOpen?: boolean;
  /** The phone tab; otherwise Chat when there are documents, Files when there are none. */
  tab?: "files" | "chat";
  scopeMenu?: "top" | "composer" | null;
  scopeQuery?: string;
  fileMenu?: { docId: string; pos: PopPos };
  folderMenu?: { folderId: string; pos: PopPos };
  accountMenu?: PopPos;
  /** The Files tab's add sheet (phones). */
  addMenu?: boolean;
  /** Settings, open. */
  settings?: boolean;
  moveFor?: string;
  /** Select mode on, with these files selected. */
  select?: string[];
  /** The move sheet open for these files, as select mode's Move opens it. */
  moveMany?: string[];
  overviewFor?: string;
  creatingFolder?: boolean;
  /** The source the viewer shows: an answer and one of its source numbers. */
  viewer?: { messageId: string; n: number };
  /** The History dropdown, open, with anything inside it open too. */
  history?: HistoryInitial & { pos: { right: number; top: number }; now: number };
}

export interface AppViewProps {
  user: User;
  features: Features;
  usage: Usage | null;
  documents: DocumentInfo[];
  folders: Folder[];
  folderLimit: number;
  scope: Scope;
  uploads: UploadItem[];
  suggestions: Map<string, FolderSuggestionView>;
  leaving: Set<string>;
  batch: BatchView | null;
  thread: ThreadItem[];
  /** Saved chats, newest first, and the one on screen (null for a new chat not yet asked). */
  chats: Chat[];
  activeChatId: string | null;
  freshId: string | null;
  answerScopes: Record<string, AnswerScope>;
  glowId: string | null;
  asking: boolean;
  /** The question being answered belongs to the chat on screen (false after switching away). */
  askingHere?: boolean;
  stage: number;
  question: string;
  error: string | null;
  /** Seconds before another question may be sent (rate limit), 0 when free. */
  askWait: number;
  /** [uploaded, asked, opened a source]. */
  confirmOpen?: boolean;
  confirmDialog?: React.ReactNode;
  toastView?: React.ReactNode;
  initial?: AppViewInitial;
  /** Forces the phone layout (for fixtures); otherwise the window width decides. */
  phone?: boolean;
  composerRef?: React.Ref<HTMLTextAreaElement>;
  onScope: (scope: Scope) => void;
  onNewChat: () => void;
  onOpenChat: (chat: Chat) => void;
  onRenameChat: (chat: Chat, title: string) => void;
  onDeleteChat: (chat: Chat) => void;
  /** Saved chats not loaded yet, and how to load the next 50 or search all of them. */
  chatsMore?: number;
  onLoadMoreChats?: () => Promise<void>;
  onSearchChats?: (q: string, before?: string | null) => Promise<ChatPage>;
  onPickFile: () => void;
  onPickFolder: () => void;
  onQuestion: (q: string) => void;
  onAsk: (q: string) => void;
  onLoadSamples: () => void;
  onSampleRevision: () => void;
  onMove: (documentId: string, folderId: string | null) => void;
  /** Select mode's Move: several files to one folder (or Unfiled), in one request. */
  onMoveMany: (documentIds: string[], folderId: string | null) => void;
  /** Select mode's Move into a folder made on the spot. */
  onCreateFolderAndMove: (name: string, documentIds: string[]) => void;
  /** Select mode's Delete: asks first, and calls onConfirmed (which ends select mode) once the person agrees. */
  onDeleteMany: (documentIds: string[], onConfirmed: () => void) => void;
  onCreateFolder: (name: string, moveDocumentId?: string) => void;
  onRenameFolder: (folder: Folder, name: string) => void;
  onDeleteFolder: (folder: Folder) => void;
  onAccept: (doc: DocumentInfo, s: FolderSuggestionView) => void;
  onFileAll: () => void;
  onDismissBatch: () => void;
  onRemoveUpload: (id: string) => void;
  onPickVersion: (doc: DocumentInfo) => void;
  onDelete: (doc: DocumentInfo) => void;
  onDropFiles: (files: FileList) => void;
  onSignOut: () => void;
  onDeleteAccount: () => void;
  onRevealed: (id: string) => void;
  onChooseScopeAll: () => void;
}

export function AppView({ composerRef, ...p }: AppViewProps) {
  const { documents, folders, scope, thread, usage, initial } = p;
  const phoneNow = useIsPhone();
  const isPhone = p.phone ?? phoneNow;
  const isWide = useIsWide();
  const isRoomy = useIsRoomy();
  const [sideOpen, setSideOpen] = useState(initial?.sideOpen ?? true);
  const [tab, setTab] = useState<"files" | "chat">(initial?.tab ?? (documents.length ? "chat" : "files"));
  const [viewer, setViewer] = useState<{ messageId: string; n: number; q?: number } | null>(initial?.viewer ?? null);
  const [history, setHistory] = useState<{ pos: { right: number; top: number }; now: number } | null>(() =>
    initial?.history ? { pos: initial.history.pos, now: initial.history.now } : null,
  );
  const [lastHistory, setLastHistory] = useState(history);
  const historyBtn = useRef<HTMLButtonElement>(null);
  const [scopeMenu, setScopeMenu] = useState<"top" | "composer" | null>(initial?.scopeMenu ?? null);
  const [scopeQ, setScopeQ] = useState(initial?.scopeQuery ?? "");
  const [menu, setMenu] = useState<Menu | null>(() => {
    if (initial?.fileMenu) {
      const doc = documents.find((d) => d.id === initial.fileMenu!.docId);
      if (doc) return { kind: "file", doc, pos: initial.fileMenu.pos };
    }
    if (initial?.folderMenu) {
      const folder = folders.find((f) => f.id === initial.folderMenu!.folderId);
      if (folder) return { kind: "folder", folder, pos: initial.folderMenu.pos };
    }
    if (initial?.accountMenu) return { kind: "account", pos: initial.accountMenu };
    if (initial?.addMenu) return { kind: "add", pos: { left: 8, bottom: 8, up: true } };
    return null;
  });
  // Kept after the menu closes so it can fade out with its content.
  const [lastMenu, setLastMenu] = useState<Menu | null>(menu);
  const [moveOpen, setMoveOpen] = useState(!!initial?.moveFor || !!initial?.moveMany?.length);
  // What the sheet moves: one file from its menu, or the selection (kept while the sheet fades out).
  const [moveDocs, setMoveDocs] = useState<{ docs: DocumentInfo[]; bulk: boolean }>(() =>
    initial?.moveMany?.length
      ? { docs: documents.filter((d) => initial.moveMany!.includes(d.id)), bulk: true }
      : { docs: documents.filter((d) => d.id === initial?.moveFor), bulk: false },
  );
  const [selecting, setSelecting] = useState(!!initial?.select);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set(initial?.select ?? []));
  const [overviewId, setOverviewId] = useState<string | null>(initial?.overviewFor ?? null);
  const [overviewDoc, setOverviewDoc] = useState<DocumentInfo | null>(() => documents.find((d) => d.id === initial?.overviewFor) ?? null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [creatingFolder, setCreatingFolder] = useState(initial?.creatingFolder ?? false);
  const [settingsOpen, setSettingsOpen] = useState(initial?.settings ?? false);
  const threadEl = useRef<HTMLDivElement>(null);
  const threadBody = useRef<HTMLDivElement>(null);
  const composerAnchor = useRef<HTMLDivElement>(null);
  // Slash commands: open while the question is "/" plus a word; Escape hides it until the text changes.
  const [slashHidden, setSlashHidden] = useState<string | null>(null);
  const [slashActive, setSlashActive] = useState(0);
  const slashQ = slashQuery(p.question);
  const slashList = slashQ === null ? [] : matchCommands(slashQ);
  const slashOpen = slashQ !== null && slashHidden !== p.question;
  const slashIndex = Math.min(slashActive, Math.max(0, slashList.length - 1));
  // Following the newest message: true while the person is at the bottom of the thread.
  const following = useRef(true);
  const [showJump, setShowJump] = useState(false);
  // Phones: the thread has scrolled under the header (a hairline shows).
  const [threadLined, setThreadLined] = useState(false);

  const openMenu = (m: Menu) => {
    setMenu(m);
    setLastMenu(m);
  };
  const closeMenu = () => setMenu(null);
  const openMove = (d: DocumentInfo) => {
    setMoveDocs({ docs: [d], bulk: false });
    setMoveOpen(true);
  };
  const closeMove = () => setMoveOpen(false);
  const startSelect = (documentId?: string) => {
    setMenu(null);
    setSelecting(true);
    setSelectedIds(new Set(documentId ? [documentId] : []));
  };
  const endSelect = () => {
    setSelecting(false);
    setSelectedIds(new Set());
  };
  const moveSelected = (ids: string[]) => {
    const docs = documents.filter((d) => ids.includes(d.id));
    if (!docs.length) return;
    setMoveDocs({ docs, bulk: true });
    setMoveOpen(true);
  };
  const deleteSelected = (ids: string[]) => {
    if (ids.length) p.onDeleteMany(ids, endSelect);
  };
  const closeOverview = () => setOverviewId(null);
  const closeScopeMenu = () => setScopeMenu(null);

  /*
   * The thread follows the newest message as it grows (a question, the stage line, the answer being
   * written, its sources), but only while the person is at the bottom. Scrolling up stops it and shows
   * Jump to latest; scrolling back down, the button, or asking again starts it. Only the person's own
   * input (wheel, touch, keys) stops it, so the app's own scrolling never does.
   */
  useEffect(() => {
    const el = threadEl.current;
    const body = threadBody.current;
    if (!el || !body) return;
    let lastInput = -Infinity;
    const input = () => {
      lastInput = performance.now();
    };
    const onKey = (e: KeyboardEvent) => {
      if (["ArrowUp", "PageUp", "Home"].includes(e.key)) input();
    };
    const onScroll = () => {
      setThreadLined(el.scrollTop > 0);
      const gap = el.scrollHeight - el.scrollTop - el.clientHeight;
      if (gap < 24) {
        following.current = true;
        setShowJump(false);
      } else if (performance.now() - lastInput < 800) {
        following.current = false;
        setShowJump(true);
      }
    };
    // Pinned, not smooth-scrolled: a smooth scroll per new line would lag behind and jitter.
    const ro = new ResizeObserver(() => {
      if (following.current) el.scrollTop = el.scrollHeight;
    });
    ro.observe(body);
    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("wheel", input, { passive: true });
    el.addEventListener("touchmove", input, { passive: true });
    el.addEventListener("keydown", onKey);
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("wheel", input);
      el.removeEventListener("touchmove", input);
      el.removeEventListener("keydown", onKey);
    };
  }, []);
  // Another chat opens at its newest message.
  useLayoutEffect(() => {
    const el = threadEl.current;
    following.current = true;
    if (el) el.scrollTop = el.scrollHeight;
  }, [p.activeChatId]);
  const jumpToLatest = () => {
    const el = threadEl.current;
    following.current = true;
    setShowJump(false);
    el?.scrollTo({ top: el.scrollHeight, behavior: reducedMotionNow() ? "auto" : "smooth" });
  };
  /** Asking always brings the thread down to the new question. */
  const ask = (q: string) => {
    following.current = true;
    setShowJump(false);
    p.onAsk(q);
  };

  // Phones: choosing a file to chat with goes to the Chat tab; starting a batch upload goes to Files.
  const scopeKeyNow = scope.kind === "doc" ? scope.id : null;
  const [seenDocScope, setSeenDocScope] = useState(scopeKeyNow);
  if (scopeKeyNow !== seenDocScope) {
    setSeenDocScope(scopeKeyNow);
    if (scopeKeyNow) setTab("chat");
  }
  const [seenBatch, setSeenBatch] = useState(!!p.batch);
  if (!!p.batch !== seenBatch) {
    setSeenBatch(!!p.batch);
    if (p.batch) setTab("files");
  }
  // A chat opening (after the loader or from History): its messages rise in, newest first, for a
  // moment. Keyed by the first message, so a question answered in the same chat never replays it.
  const head = thread[0];
  const firstId = head ? (head.kind === "divider" ? head.id : head.message.id) : null;
  const [seenFirst, setSeenFirst] = useState(firstId);
  const [opening, setOpening] = useState(firstId !== null);
  if (firstId !== seenFirst) {
    setSeenFirst(firstId);
    if (firstId !== null && firstId !== "pending" && seenFirst !== "pending") setOpening(true);
  }
  useEffect(() => {
    if (!opening) return;
    const t = setTimeout(() => setOpening(false), 900);
    return () => clearTimeout(t);
  }, [opening, firstId]);
  // Another chat on screen: its sources are not the ones the viewer showed.
  const [seenChat, setSeenChat] = useState(p.activeChatId);
  if (p.activeChatId !== seenChat) {
    setSeenChat(p.activeChatId);
    setViewer(null);
  }

  // With room for both, an answer comes with its source open beside it. Closing the source is
  // remembered until the person opens one again.
  const [sourceClosed, setSourceClosed] = useState(false);
  const closeSource = () => {
    setSourceClosed(true);
    setViewer(null);
  };
  const [revealedId, setRevealedId] = useState<string | null>(null);
  const newest = p.asking || (p.freshId !== null && p.freshId !== revealedId && thread.some((t) => t.kind === "message" && t.message.id === p.freshId)) ? undefined : thread.findLast((t) => t.kind === "message" && t.message.role === "assistant");
  const newestSource = newest?.kind === "message" ? newest.message.sources.find((s) => s.kind === "cited") : undefined;
  const beside = isRoomy && newest?.kind === "message" && newestSource ? newest.message.id : null;
  const [paired, setPaired] = useState<string | null>(null);
  if (beside !== paired) {
    setPaired(beside);
    if (beside && newestSource && !sourceClosed) setViewer({ messageId: beside, n: newestSource.n });
  }

  const closeHistory = (refocus = false) => {
    setHistory(null);
    if (refocus) historyBtn.current?.focus();
  };
  // Escape closes one layer at a time. Menus, dialogs and the rename field handle it first and mark it
  // handled (preventDefault); this window listener runs after them: the History dropdown, then the viewer.
  const historyOpen = !!history;
  const viewerOpen = !!viewer;
  // Escape leaves select mode, once anything on top of it (a menu, a dialog) has had it.
  useEffect(() => {
    if (!selecting) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || historyOpen) return;
      e.preventDefault();
      setSelecting(false);
      setSelectedIds(new Set());
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selecting, historyOpen]);
  useEffect(() => {
    if (!historyOpen && !viewerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      e.preventDefault();
      if (historyOpen) {
        setHistory(null);
        historyBtn.current?.focus();
      } else if (!selecting) closeSource();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [historyOpen, viewerOpen, selecting]);

  const info = scopeInfo(scope, documents, folders);
  const hasDocs = documents.length > 0;
  const empty = thread.length === 0;
  const busyUploads = p.uploads.some((u) => u.stage !== "done" && u.stage !== "error");
  /** Nothing to ask yet, so the question box gives way to the two ways to add a file. */
  const firstVisit = !isPhone && empty && !hasDocs && !busyUploads;
  const credits = usage?.credits;
  const creditsOut = !!credits && !credits.unlimited && credits.left !== null && credits.left < credits.perQuestion;
  const dailyCapReached = !!usage && usage.questionsToday.used >= usage.questionsToday.limit;
  const scopeEmpty = hasDocs && info.n === 0;
  const blocked = p.askWait > 0 || dailyCapReached || creditsOut || scopeEmpty;
  const canSend = !!p.question.trim() && !p.asking && !blocked;
  const maxChars = usage?.maxQuestionChars ?? 2000;
  const revealing = p.freshId !== null && thread.some((t) => t.kind === "message" && t.message.id === p.freshId);
  const items = scopeItems(scope, documents, folders, scopeQ);
  const scopeSearchOn = documents.length > 8;
  const pickSlash = (c: SlashCommand) => {
    setSlashActive(0);
    if (c.action.kind === "scope") {
      p.onQuestion("");
      setScopeMenu("composer");
      return;
    }
    p.onQuestion(c.action.text);
    requestAnimationFrame(() => {
      const el = composerAnchor.current?.closest("form")?.querySelector("textarea");
      if (!el) return;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });
  };
  const pickScope = (s: Scope) => {
    setScopeMenu(null);
    setScopeQ("");
    if (s.kind === "doc") setTab("chat");
    p.onScope(s);
  };
  const toggleSide = () => setSideOpen((o) => !o);
  const modalOpen = moveOpen || !!overviewId || !!p.confirmOpen || settingsOpen;
  const toggleHistory = (rect: DOMRect) => {
    if (history) {
      setHistory(null);
      return;
    }
    setMenu(null);
    setScopeMenu(null);
    const h = { pos: { right: Math.max(8, Math.round(window.innerWidth - rect.right)), top: Math.round(rect.bottom + 6) }, now: Date.now() };
    setHistory(h);
    setLastHistory(h);
  };
  const newChat = () => {
    setHistory(null);
    setViewer(null);
    setTab("chat");
    p.onNewChat();
  };
  // The source on screen, found again in the thread so it follows the message it belongs to.
  const viewerMessage = viewer ? thread.find((t) => t.kind === "message" && t.message.id === viewer.messageId) : undefined;
  const viewerSource = viewer && viewerMessage?.kind === "message" ? (viewerMessage.message.sources.find((x) => x.n === viewer.n) ?? null) : null;
  const notice = noticeText();

  function noticeText(): { text: string; tone: "amber" | "plain"; action?: { label: string; onClick: () => void } } | null {
    if (p.error) return { text: p.error + (p.askWait > 0 && p.askWait < 90 ? ` (${shortWait(p.askWait)} left)` : ""), tone: "amber" };
    if (dailyCapReached && usage) {
      const at = new Date(usage.questionsToday.resetsAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      return { text: `You've used all ${usage.questionsToday.limit} questions for today. You can ask again at ${at}.`, tone: "amber" };
    }
    if (creditsOut && credits) {
      const at = new Date(credits.resetsAt).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
      return { text: `You've used your AI credits for this ${credits.period}. They reset on ${at}. Your documents and past answers are still here.`, tone: "amber" };
    }
    if (scopeEmpty) return { text: `${info.name} has no documents yet. Move some in, or ask all documents.`, tone: "plain", action: { label: "Ask all documents", onClick: p.onChooseScopeAll } };
    return null;
  }

  const fileMenuItems = (d: DocumentInfo): PopItem[] => {
    const folder = d.folderId ? folders.find((f) => f.id === d.folderId) : undefined;
    const sample = d.name === SAMPLE_CONTRACT && d.currentVersion === 1;
    return [
      { label: "Chat with this file", icon: "chat", onSelect: () => pickScope({ kind: "doc", id: d.id }) },
      { label: folder ? "Move to another folder" : "Move to a folder", icon: "move", hint: folder?.name, onSelect: () => openMove(d) },
      { label: "Upload new version", icon: "up", onSelect: () => p.onPickVersion(d) },
      ...(sample ? [{ label: "Use the sample revision", icon: "up" as const, onSelect: p.onSampleRevision }] : []),
      ...(d.currentVersion > 1
        ? [{ label: `On version ${d.currentVersion}`, icon: "history" as const, info: true }]
        : []),
      ...(p.features.answers || d.summary
        ? [
            {
              label: "Read the overview",
              icon: "info" as const,
              hint: d.summary ? undefined : "writing",
              onSelect: () => {
                setOverviewId(d.id);
                setOverviewDoc(d);
              },
            },
          ]
        : []),
      { label: "Delete…", icon: "del", danger: true, divider: true, onSelect: () => p.onDelete(d) },
    ];
  };

  const viewedFolder = scope.kind === "folder" ? folders.find((f) => f.id === scope.id) : undefined;
  const folderLimitReached = folders.length >= p.folderLimit;
  const shown = menu ?? lastMenu;
  const popItems: PopItem[] = !shown
    ? []
    : shown.kind === "file"
      ? fileMenuItems(shown.doc)
      : shown.kind === "folder"
        ? [
            { label: "Rename", icon: "edit", onSelect: () => setRenaming(shown.folder.id) },
            { label: "Delete folder…", icon: "del", danger: true, divider: true, onSelect: () => p.onDeleteFolder(shown.folder) },
          ]
        : shown.kind === "add"
          ? [
              { label: "Upload files", icon: "up", onSelect: p.onPickFile },
              { label: "Upload a folder", icon: "folder", onSelect: p.onPickFolder },
              // Folders don't nest, so inside one there is no New folder.
              ...(viewedFolder
                ? []
                : [
                    {
                      label: folderLimitReached ? `Folder limit reached (${p.folderLimit})` : "New folder",
                      icon: "newfolder" as const,
                      divider: true,
                      disabled: folderLimitReached,
                      onSelect: () => setCreatingFolder(true),
                    },
                  ]),
            ]
          : [
              { label: "Settings", icon: "settings", divider: true, onSelect: () => setSettingsOpen(true) },
              { label: "Sign out", icon: "out", onSelect: p.onSignOut },
            ];
  const popTitle = !shown
    ? ""
    : shown.kind === "file"
      ? shown.doc.name
      : shown.kind === "folder"
        ? shown.folder.name
        : shown.kind === "add"
          ? viewedFolder
            ? `Add to ${viewedFolder.name}`
            : "Add to Files"
          : `Account, ${p.user.email}`;
  const accountHeader =
    shown?.kind === "account" ? (
      <div className="accthead">
        <span className="av lg" aria-hidden>
          {initialOf(p.user.email)}
        </span>
        <div style={sx("min-width: 0; flex: 1")}>
          <div className="ell accthead-mail">{p.user.email}</div>
          {usage && (
            <div className="accthead-use">
              {usage.documents.used} of {usage.documents.limit} documents, {usage.questionsToday.used} question{usage.questionsToday.used === 1 ? "" : "s"} today
            </div>
          )}
        </div>
      </div>
    ) : undefined;
  const chatTitle = p.activeChatId ? (p.chats.find((c) => c.id === p.activeChatId)?.title ?? "Chat") : "New chat";
  const openAccount = (rect: DOMRect, fromRow: boolean) =>
    menu?.kind === "account"
      ? closeMenu()
      : openMenu({
          kind: "account",
          pos: fromRow ? { up: true, left: Math.max(8, rect.left), bottom: Math.max(8, window.innerHeight - rect.top + 6) } : popPosition(rect),
        });


  const shownHistory = history ?? lastHistory;
  const phoneTab = (t: "files" | "chat", label: string, icon: React.ReactNode, onSelect: () => void) => (
    <Btn type="button" role="tab" className="btn tab" aria-selected={tab === t} aria-controls={t === "files" ? "tab-files" : "tab-chat"} onClick={onSelect}>
      {icon}
      <span>{label}</span>
    </Btn>
  );

  return (
    <div className="approot" style={sx("min-height: 640px; height: 100dvh; color: var(--c-1d1c1a); font-size: 14px; background: var(--side)")}>
      <div className={`screen app ${tab === "files" ? "t-files" : "t-chat"}`} style={sx("height: 100%; display: flex; flex-direction: column")} inert={modalOpen}>
        <div className="cols" style={sx("flex: 1; min-height: 0; display: flex")}>
          <Sidebar
            open={sideOpen}
            isPhone={isPhone}
            email={p.user.email}
            documents={documents}
            folders={folders}
            folderLimit={p.folderLimit}
            scope={scope}
            uploads={p.uploads}
            suggestions={p.suggestions}
            leaving={p.leaving}
            usage={usage}
            batch={p.batch}
            menuFor={menu?.kind === "file" ? menu.doc.id : null}
            folderMenuFor={menu?.kind === "folder" ? menu.folder.id : null}
            accountOpen={menu?.kind === "account"}
            creatingFolder={creatingFolder}
            onCreatingFolder={setCreatingFolder}
            renamingFolder={renaming}
            onRenamingFolder={setRenaming}
            onToggleSide={toggleSide}
            onPickFile={p.onPickFile}
            onPickFolder={p.onPickFolder}
            onScope={pickScope}
            onFileMenu={(doc, rect) => openMenu({ kind: "file", doc, pos: popPosition(rect) })}
            onFolderMenu={(folder, rect) => openMenu({ kind: "folder", folder, pos: popPosition(rect) })}
            onAccountMenu={(rect) => openAccount(rect, true)}
            onAddMenu={(rect) => (menu?.kind === "add" ? closeMenu() : openMenu({ kind: "add", pos: popPosition(rect) }))}
            addOpen={menu?.kind === "add"}
            onLoadSamples={p.onLoadSamples}
            onAccept={p.onAccept}
            onMove={(id, folderId) => p.onMove(id, folderId)}
            selecting={selecting}
            selectedIds={selectedIds}
            onSelectStart={startSelect}
            onSelectionChange={setSelectedIds}
            onSelectEnd={endSelect}
            onMoveSelected={moveSelected}
            onDeleteSelected={deleteSelected}
            onRemoveUpload={p.onRemoveUpload}
            onFileAll={p.onFileAll}
            onDismissBatch={p.onDismissBatch}
            onCreateFolder={(name) => p.onCreateFolder(name)}
            onRenameFolder={p.onRenameFolder}
            onDropFiles={p.onDropFiles}
          />

          {/* The floating panel: inset from the window on a tinted page (full-bleed on phones, see .panel). */}
          <main id="tab-chat" className="panel" style={sx("flex: 1; min-width: 0; display: flex; flex-direction: column; padding-top: var(--safe-top)")}>
            {isPhone ? (
              <PhoneHeader title={chatTitle} lined={threadLined}>
                <Btn
                  ref={historyBtn}
                  type="button"
                  className={`btn ib tap${history ? " on" : ""}`}
                  onClick={(e) => toggleHistory(e.currentTarget.getBoundingClientRect())}
                  aria-haspopup="dialog"
                  aria-expanded={!!history}
                  aria-controls="hist-pop"
                  aria-label="History"
                >
                  <ClockIcon />
                </Btn>
                <Btn type="button" className="btn ib tap" onClick={newChat} aria-label="New chat">
                  <ComposeIcon />
                </Btn>
                <AvatarButton email={p.user.email} open={menu?.kind === "account"} onOpen={(rect) => openAccount(rect, false)} />
              </PhoneHeader>
            ) : (
              <div style={sx("height: 52px; flex: none; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 0 12px")}>
                <div style={sx("display: flex; align-items: center; gap: 4px; min-width: 0")}>
                  {!sideOpen && (
                    <Btn type="button" className="btn fade tap ib wide" onClick={toggleSide} aria-label="Open files panel" title="Open files panel">
                      <SidebarIcon />
                    </Btn>
                  )}
                  <h1 className="ell chattitle">{chatTitle}</h1>
                </div>
                <div style={sx("display: flex; align-items: center; gap: 6px; flex: none")}>
                  <Btn
                    ref={historyBtn}
                    type="button"
                    className={`btn tap hbtn${history ? " on" : ""}`}
                    onClick={(e) => toggleHistory(e.currentTarget.getBoundingClientRect())}
                    aria-haspopup="dialog"
                    aria-expanded={!!history}
                    aria-controls="hist-pop"
                    aria-label="History"
                  >
                    <ClockIcon />
                    <span className="hlbl">History</span>
                  </Btn>
                  {!empty && (
                    <Btn type="button" className="btn tap hbtn" onClick={newChat} aria-label="New chat">
                      <ComposeIcon />
                      <span className="hlbl">New chat</span>
                    </Btn>
                  )}
                </div>
              </div>
            )}

            <div className={empty && !isPhone ? "tarea fresh" : "tarea"}>
              <div ref={threadEl} className="thread" style={sx("flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior-y: contain")}>
                {!p.features.answers && (
                  <div
                    style={sx(
                      "max-width: 680px; margin: 4px auto 12px; display: flex; gap: 10px; align-items: center; font-size: 13px; color: var(--c-8a5a0b); background: var(--c-fbf3e2); border: 1px solid var(--c-f1dfb8); border-radius: 8px; padding: 7px 12px",
                    )}
                  >
                    <span style={sx("font-weight: 600")}>Demo mode</span>
                    No AI key is set on this server, so you&apos;ll see the best-matching passages instead of written answers.
                  </div>
                )}
                {empty && isPhone && (
                  <div className="cempty">
                    <Hello hasDocs={hasDocs} body={hasDocs ? "Answers come only from your documents and quote the exact passage." : "Upload a file. Every answer shows the passage it came from."} />
                    {hasDocs && <Starters documents={documents} disabled={blocked} onAsk={ask} />}
                    {!hasDocs && !busyUploads && (
                      <div className="cempty-acts">
                        <Btn type="button" className="btn pbtn" onClick={p.onPickFile}>
                          <UploadIcon size={18} />
                          Upload files
                        </Btn>
                        <Btn type="button" className="btn ptextbtn" onClick={p.onLoadSamples}>
                          Try sample documents
                        </Btn>
                      </div>
                    )}
                  </div>
                )}
                {empty && !isPhone && (
                  <Hello
                    hasDocs={hasDocs}
                    body={
                      hasDocs
                        ? "Answers use only your documents and quote the exact passage."
                        : `Upload a ${FILE_TYPES_PHRASE} file. Every answer shows the passage it came from, and if your documents don't say, you're told so.`
                    }
                  />
                )}
                <div ref={threadBody} className={opening ? "tbody topen" : "tbody"} style={sx("max-width: 680px; margin: 0 auto; padding: 8px 0 24px; display: flex; flex-direction: column; gap: 24px")}>
                  {thread.map((t, i) => {
                    if (t.kind === "divider") return <ScopeDivider key={t.id} text={t.text} dot={t.dot} />;
                    const m = t.message;
                    const before = thread.slice(0, i).reverse().find((x) => x.kind === "message" && x.message.role === "user");
                    const question = before?.kind === "message" ? before.message.content : null;
                    const latest = m.role === "assistant" && !thread.slice(i + 1).some((x) => x.kind === "message" && x.message.role === "assistant");
                    return (
                      <MessageView
                        key={m.id}
                        message={m}
                        fresh={m.id === p.freshId}
                        scope={p.answerScopes[m.id]}
                        open={viewerSource && viewer?.messageId === m.id ? viewer.n : 0}
                        glow={p.glowId === m.id}
                        openQuote={viewer?.q ?? 0}
                        onOpenSource={(n, q) => {
                          setSourceClosed(false);
                          setViewer({ messageId: m.id, n, q });
                          setHistory(null);
                        }}
                        onUpload={p.onPickFile}
                        onAskAgain={question ? () => ask(question) : undefined}
                        latest={latest}
                        onRevealed={() => {
                          setRevealedId(m.id);
                          p.onRevealed(m.id);
                        }}
                      />
                    );
                  })}
                  {p.asking && (p.askingHere ?? true) && !revealing && <Thinking stages={STAGES} at={Math.min(p.stage, STAGES.length - 1)} />}
                </div>
              </div>
              <Btn type="button" className={`jump hit${showJump ? " on" : ""}`} onClick={jumpToLatest} inert={!showJump} aria-hidden={!showJump}>
                <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 5v14M6 13l6 6 6-6" />
                </svg>
                Jump to latest
              </Btn>
            </div>

            {firstVisit && (
              <div className="firstacts rise">
                <div>
                  <Btn type="button" className="btn pri" onClick={p.onPickFile}>
                    Upload files
                  </Btn>
                  <Btn type="button" className="btn sec" onClick={p.onLoadSamples}>
                    Try sample documents
                  </Btn>
                </div>
                <p>Or drop files anywhere in the left panel.</p>
              </div>
            )}
            <div className="cmp" hidden={firstVisit} style={sx("flex: none; padding-left: 12px; padding-right: 12px")}>
              <div style={sx("max-width: 680px; margin: 0 auto")}>
                {notice && (
                  <div
                    role="status"
                    className="rise t13"
                    style={sx(
                      notice.tone === "amber"
                        ? "margin-bottom: 10px; display: flex; gap: 10px; align-items: center; font-size: 13px; line-height: 1.5; color: var(--c-8a5a0b); background: var(--c-fbf3e2); border: 1px solid var(--c-f1dfb8); border-radius: 8px; padding: 7px 12px"
                        : "margin-bottom: 10px; display: flex; gap: 10px; align-items: center; font-size: 13px; line-height: 1.5; color: var(--c-4a4743); background: var(--c-ffffff); border: 1px solid var(--c-e7e4de); border-radius: 8px; padding: 7px 8px 7px 12px",
                    )}
                  >
                    <span style={sx("flex: 1")}>{notice.text}</span>
                    {notice.action && (
                      <Btn
                        type="button"
                        className="btn"
                        onClick={notice.action.onClick}
                        style={sx("height: 26px; flex: none; border: 1px solid var(--c-e7e4de); background: var(--c-ffffff); border-radius: 8px; padding: 0 10px; font-size: 12px; color: var(--c-1d1c1a)")}
                      >
                        {notice.action.label}
                      </Btn>
                    )}
                  </div>
                )}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (canSend) ask(p.question);
                  }}
                  style={sx(
                    "position: relative; background: var(--c-ffffff); border: 1px solid var(--c-e7e4de); border-radius: 16px; padding: 10px 10px 10px 18px; box-shadow: var(--elev-2)",
                  )}
                >
                  <SlashMenu open={slashOpen} commands={slashList} active={slashIndex} onHover={setSlashActive} onPick={pickSlash} />
                  <label style={sx("display: block")}>
                    <span className="srOnly">Your question</span>
                    <textarea
                      ref={composerRef}
                      rows={1}
                      className="ask"
                      value={p.question}
                      maxLength={maxChars}
                      onChange={(e) => {
                        p.onQuestion(e.target.value);
                        setSlashActive(0);
                      }}
                      role={slashOpen ? "combobox" : undefined}
                      aria-expanded={slashOpen ? true : undefined}
                      aria-controls={slashOpen ? SLASH_LIST_ID : undefined}
                      aria-activedescendant={slashOpen && slashList[slashIndex] ? `slash-${slashList[slashIndex].name}` : undefined}
                      onKeyDown={(e) => {
                        if (slashOpen) {
                          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                            e.preventDefault();
                            const n = slashList.length;
                            if (n) setSlashActive((slashIndex + (e.key === "ArrowDown" ? 1 : n - 1)) % n);
                            return;
                          }
                          if ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab") {
                            if (slashList[slashIndex]) {
                              e.preventDefault();
                              pickSlash(slashList[slashIndex]);
                              return;
                            }
                          }
                          if (e.key === "Escape") {
                            e.preventDefault();
                            setSlashHidden(p.question);
                            return;
                          }
                        }
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          if (canSend) ask(p.question);
                        }
                      }}
                      placeholder={hasDocs ? "Ask about your documents, or type /" : "Upload a document first, then ask"}
                      style={sx(
                        "display: block; width: 100%; resize: none; border: 0; outline: none; background: transparent; font: inherit; font-size: 15px; line-height: 1.5; padding: 6px 0; color: var(--c-1d1c1a); min-height: 34px; max-height: 180px; field-sizing: content",
                      )}
                    />
                  </label>
                  <div ref={composerAnchor} style={sx("display: flex; align-items: center; justify-content: space-between; margin-top: 4px; position: relative")}>
                    <ScopeMenu
                      open={scopeMenu === "composer"}
                      heading="Ask within"
                      placement="above"
                      items={items}
                      searchOn={scopeSearchOn}
                      query={scopeQ}
                      onQuery={setScopeQ}
                      onPick={pickScope}
                      onClose={closeScopeMenu}
                      anchor={composerAnchor}
                    />
                    <div style={sx("display: flex; gap: 6px; align-items: center; min-width: 0")}>
                      <Btn
                        type="button"
                        className="btn tap"
                        onClick={p.onPickFile}
                        aria-label="Upload a document"
                        style={sx(
                          "width: 32px; height: 32px; flex: none; border: 1px solid var(--c-e7e4de); background: var(--c-ffffff); border-radius: 99px; color: var(--c-4a4743); display: inline-flex; align-items: center; justify-content: center",
                        )}
                      >
                        <PlusIcon size={15} />
                      </Btn>
                      <Btn
                        type="button"
                        className="btn tap chip solid t13"
                        onClick={() => setScopeMenu((m) => (m === "composer" ? null : "composer"))}
                        aria-haspopup="menu"
                        aria-expanded={scopeMenu === "composer"}
                        aria-label={`Asking ${info.name}, ${info.count}. Change what to ask`}
                        style={sx(
                          "height: 32px; min-width: 0; border-radius: 99px; padding: 0 12px; display: inline-flex; align-items: center; gap: 7px; font-size: 13px; color: var(--c-1d1c1a)",
                        )}
                      >
                        <span style={info.dot} />
                        <span style={sx("max-width: 34vw; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{info.name}</span>
                        <ChevronIcon size={12} />
                      </Btn>
                    </div>
                    <Btn
                      type="submit"
                      className="btn hit"
                      aria-label="Ask"
                      disabled={!canSend}
                      title={p.askWait > 0 ? `You can ask again in ${shortWait(p.askWait)}` : undefined}
                      style={sx(
                        `width: 34px; height: 34px; flex: none; border: 0; border-radius: 99px; display: inline-flex; align-items: center; justify-content: center; color: ${canSend ? "var(--c-faf9f6)" : "var(--c-8a857d)"}; background: ${canSend ? "var(--c-1d1c1a)" : "var(--c-e7e4de)"}`,
                      )}
                    >
                      <SendIcon />
                    </Btn>
                  </div>
                </form>
                {empty && !isPhone && hasDocs && <Starters documents={documents} disabled={blocked} onAsk={ask} />}
                {p.question.length > maxChars * 0.9 && (
                  <p className="climit">
                    {p.question.length} of {maxChars} characters
                  </p>
                )}
              </div>
            </div>
          </main>

          <SourceViewer source={viewerSource} quote={viewer?.q ?? 0} onQuote={(q) => setViewer((v) => v && { ...v, q })} phone={isPhone} wide={isWide} onClose={closeSource} />
        </div>

        <nav className="tabbar" role="tablist" aria-label="Sections">
          {phoneTab("files", "Files", <FilesTabIcon filled={tab === "files"} />, () => {
            setTab("files");
            setHistory(null);
          })}
          {phoneTab("chat", "Chat", <ChatIcon size={22} filled={tab === "chat"} />, () => setTab("chat"))}
        </nav>
      </div>

      <HistoryMenu
        open={!!history}
        pos={shownHistory?.pos ?? null}
        phone={isPhone}
        now={shownHistory?.now ?? 0}
        chats={p.chats}
        activeId={p.activeChatId}
        initial={initial?.history}
        onNewChat={() => {
          newChat();
          historyBtn.current?.focus();
        }}
        onOpen={(c) => {
          closeHistory();
          setTab("chat");
          if (c.id !== p.activeChatId) p.onOpenChat(c);
        }}
        more={p.chatsMore}
        onLoadMore={p.onLoadMoreChats}
        onSearch={p.onSearchChats}
        onRename={p.onRenameChat}
        onDelete={p.onDeleteChat}
        onClose={() => closeHistory(true)}
      />
      <PopMenu open={!!menu} pos={shown?.pos ?? null} title={popTitle} items={popItems} onClose={closeMenu} className={shown?.kind === "account" ? "acct" : ""} header={accountHeader} />
      <MoveSheet
        docs={moveDocs.docs}
        open={moveOpen}
        folders={folders}
        folderLimit={p.folderLimit}
        onMove={(folderId) => {
          const ids = moveDocs.docs.map((d) => d.id);
          if (moveDocs.bulk) {
            p.onMoveMany(ids, folderId);
            endSelect();
          } else if (ids[0]) p.onMove(ids[0], folderId);
          closeMove();
        }}
        onCreate={(name) => {
          const ids = moveDocs.docs.map((d) => d.id);
          if (moveDocs.bulk) {
            p.onCreateFolderAndMove(name, ids);
            endSelect();
          } else if (ids[0]) p.onCreateFolder(name, ids[0]);
          closeMove();
        }}
        onClose={closeMove}
      />
      <OverviewDialog doc={documents.find((d) => d.id === overviewDoc?.id) ?? overviewDoc} open={!!overviewId} onClose={closeOverview} />
      {/* Before the confirm, so Delete account's confirm opens on top of Settings. */}
      <SettingsView
        open={settingsOpen}
        email={p.user.email}
        usage={usage}
        paused={!!p.confirmOpen}
        onClose={() => setSettingsOpen(false)}
        onDeleteAccount={p.onDeleteAccount}
      />
      {p.confirmDialog}
      {p.toastView}
    </div>
  );
}
