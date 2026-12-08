import React, { useState, useRef, useEffect, useMemo, useId } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUp,
  Compass,
  Headset,
  Heart,
  RotateCcw,
  Ruler,
  Search,
  ShoppingBag,
  Truck,
  Undo2,
  X
} from 'lucide-react';
import { getStoredToken } from '../services/authApi';
import { getMyChatThreadApi, type AiMessageItem } from '../services/aiConversationApi';
import {
  getOrderDetail,
  getReturnableOrders,
  cancelOrder as apiCancelOrder,
  returnOrder as apiReturnOrder,
  type MyOrderDetail,
  type ReturnCandidate,
  type ReturnOrderResponse
} from '../services/orderApi';
import { queryClient } from '../lib/queryClient';
import { SizeGuideVisual } from './chat/SizeGuideVisual';
import { OrderStatusCard } from './chat/OrderStatusCard';
import { SizeRecommendationCard } from './chat/SizeRecommendationCard';
import { ReturnOrderList } from './chat/ReturnOrderList';
import { RETURN_REASONS, formatInr, orderStatusLabel, returnStatusLabel, statusToneClasses } from '../utils/orderStatus';
import { useShop } from '../context/ShopContext';
import { useAuth } from '../context/AuthContext';
import { clearRecentSearches, recordSearch } from '../utils/shopperSignals';
import { NovaMark, NovaWordmark } from './chat/NovaMark';
import { ChatHome, type HelpAction } from './chat/ChatHome';
import { ProductFinder, type FinderPreset } from './chat/ProductFinder';
import { RecommendationsPanel } from './chat/RecommendationsPanel';
import { ChatProductGrid } from './chat/ChatProductCard';
import { SearchTypeahead } from './chat/SearchTypeahead';
import { useTypeahead, type TypeaheadItem } from './chat/useTypeahead';
import { type ChatProduct, fromAgentCard, stripEmoji } from './chat/chatProduct';

interface RichAction {
  label: string;
  action: string;
  style?: 'primary' | 'destructive' | 'secondary';
}

interface ChatCard {
  card_type:
    | 'PRODUCT'
    | 'ORDER_STATUS'
    | 'ORDER_CONFIRMATION'
    | 'RETURN_CONFIRMATION'
    | 'RETURN_ORDER_LIST'
    | 'PRODUCT_FINDER'
    | 'RECOMMENDATIONS'
    | string;
  id?: number | string;
  title: string;
  subtitle?: string;
  price?: number;
  image?: string;
  url?: string;
  slug?: string;
  data?: any;
}

interface ChatMessage {
  id: string;
  /** 'support' is a person from the Nova team replying from the admin dashboard. */
  sender: 'user' | 'agent' | 'support';
  text: string;
  cards?: ChatCard[];
  actions?: RichAction[];
  timestamp: string;
  /** Name shown on support replies. */
  author?: string;
}

const chatKeys = (scope: string) => ({
  conv: `clothing_ai_chat_conv_${scope}`,
  msgs: `clothing_ai_chat_msgs_${scope}`,
  // Highest message number already shown from the stored thread on the server.
  seq: `clothing_ai_chat_seq_${scope}`,
});

const timeOf = (iso?: string) =>
  iso ? new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : nowTime();

/** Turns a stored server message into a chat bubble. */
function fromServerMessage(m: AiMessageItem): ChatMessage {
  if (m.senderType === 'AGENT') {
    return {
      id: `srv-${m.id}`,
      sender: 'support',
      text: m.content,
      author: (m.modelName || 'Nova support').replace(/\s*\(Nova support\)$/, ''),
      timestamp: timeOf(m.createdAt),
    };
  }
  const cards: ChatCard[] = (m.products || []).map((p) => ({
    card_type: 'PRODUCT',
    id: p.externalProductId ?? p.productId,
    title: p.productName,
    subtitle: p.price != null ? `₹${Number(p.price).toLocaleString('en-IN')}` : undefined,
    price: p.price,
    image: p.imageUrl || `/images/${p.externalProductId ?? p.productId}.jpg`,
    url: `/products/${p.productSlug || p.externalProductId || p.productId}`,
    slug: String(p.productSlug || p.externalProductId || p.productId),
  }));
  return {
    id: `srv-${m.id}`,
    sender: m.senderType === 'USER' ? 'user' : 'agent',
    text: m.content,
    cards: cards.length ? cards : undefined,
    timestamp: timeOf(m.createdAt),
  };
}

const nowTime = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

// Helpers for multi-client isolation
function decodeJwtPayload(token: string | null): { sub?: string; email?: string; name?: string } | null {
  if (!token) return null;
  try {
    const parts = token.split('.');
    if (parts.length === 3) {
      const decoded = atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'));
      return JSON.parse(decoded);
    }
  } catch {
    return null;
  }
  return null;
}

function getGuestClientId(): string {
  try {
    let guestId = localStorage.getItem('clothing_guest_client_id');
    if (!guestId) {
      // Unguessable: this id is what lets a guest read their own stored conversation.
      const random =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : Math.random().toString(36).substring(2) + Math.random().toString(36).substring(2);
      guestId = `guest_${random}`;
      localStorage.setItem('clothing_guest_client_id', guestId);
    }
    return guestId;
  } catch {
    return 'guest_transient';
  }
}

export const AIChatWidget: React.FC = () => {
  // Product pages have a fixed buy bar on small screens; lift the launcher above it.
  const location = useLocation();
  const onProductPage = location.pathname.startsWith('/products/');
  const navigate = useNavigate();
  const { isCartOpen, cart, wishlist } = useShop();
  const { authModalOpen, openAuthModal, user } = useAuth();
  const typeaheadId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [inputFocused, setInputFocused] = useState(false);
  const [typeaheadDismissed, setTypeaheadDismissed] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Cancellation & Return interactive prompt state
  const [cancellationPromptOrder, setCancellationPromptOrder] = useState<string | null>(null);
  const [returnPromptOrder, setReturnPromptOrder] = useState<{
    orderId: string;
    returnDeadline?: string;
    daysRemaining?: number;
  } | null>(null);
  const [selectedReturnReason, setSelectedReturnReason] = useState<string>('Size/fit issue');
  const [isActionInProgress, setIsActionInProgress] = useState<boolean>(false);

  // Compute isolated client/user scope key so two clients NEVER share conversations
  const [authToken, setAuthToken] = useState<string | null>(() => getStoredToken());

  const clientScopeKey = useMemo(() => {
    const payload = decodeJwtPayload(authToken);
    if (payload?.sub) {
      return `user_${payload.sub}`;
    }
    return getGuestClientId();
  }, [authToken]);

  const welcomeMessage = useMemo<ChatMessage>(() => ({
    id: 'welcome',
    sender: 'agent',
    text: "Hi, I'm Nova's shopping assistant. I can find pieces for you, check your size, and help with orders and returns.",
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }), []);

  // Per-client isolated conversation & message state
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([welcomeMessage]);

  // Sync state whenever client changes (e.g., login, switch account, or logout)
  useEffect(() => {
    const checkToken = () => {
      const cur = getStoredToken();
      if (cur !== authToken) setAuthToken(cur);
    };
    const interval = setInterval(checkToken, 2000);
    return () => clearInterval(interval);
  }, [authToken]);

  // On sign-out, take the signed-in customer's chat off this browser. It stays on the server and
  // comes back when they sign in again.
  const previousScopeRef = useRef(clientScopeKey);
  useEffect(() => {
    const previous = previousScopeRef.current;
    previousScopeRef.current = clientScopeKey;
    if (previous !== clientScopeKey && previous.startsWith('user_')) {
      try {
        Object.values(chatKeys(previous)).forEach((k) => localStorage.removeItem(k));
      } catch {}
    }
  }, [clientScopeKey]);

  // Load client's isolated chat history
  useEffect(() => {
    try {
      const storedConv = localStorage.getItem(chatKeys(clientScopeKey).conv);
      const storedMsgs = localStorage.getItem(chatKeys(clientScopeKey).msgs);
      if (storedConv) setConversationId(storedConv);
      if (storedMsgs) {
        const parsed = JSON.parse(storedMsgs);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
          return;
        }
      }
    } catch {}
    setConversationId(null);
    setMessages([welcomeMessage]);
  }, [clientScopeKey, welcomeMessage]);

  // Save client's chat history to scoped storage
  useEffect(() => {
    if (!messages || messages.length === 0) return;
    try {
      localStorage.setItem(chatKeys(clientScopeKey).msgs, JSON.stringify(messages));
    } catch {}
  }, [messages, clientScopeKey]);

  /*
   * The stored thread on the server. On a new device (or after signing in again) it restores the
   * conversation; afterwards it brings in replies the support team sends from the admin dashboard.
   */
  const [unreadSupport, setUnreadSupport] = useState(0);
  const isOpenRef = useRef(false);
  // Which scope is being synced right now, and which scope is current (it changes on sign-in/out).
  const syncingRef = useRef<string | null>(null);
  const scopeRef = useRef(clientScopeKey);
  scopeRef.current = clientScopeKey;

  const syncThread = React.useCallback(
    async (signal?: AbortSignal) => {
      if (syncingRef.current === clientScopeKey) return;
      syncingRef.current = clientScopeKey;
      const keys = chatKeys(clientScopeKey);
      try {
        const storedSeq = Number(localStorage.getItem(keys.seq) || '0');
        let localMessages: ChatMessage[] = [];
        try {
          localMessages = JSON.parse(localStorage.getItem(keys.msgs) || '[]');
        } catch {}
        const hasLocalHistory = localMessages.some((m) => m.id !== 'welcome');
        const thread = await getMyChatThreadApi({
          sessionId: clientScopeKey.startsWith('user_') ? undefined : clientScopeKey,
          after: hasLocalHistory ? storedSeq : 0,
          signal,
        });
        // Signed in or out while the request was in flight: this answer belongs to someone else.
        if (scopeRef.current !== clientScopeKey) return;
        if (!thread || !thread.messages?.length) return;
        const maxSeq = Math.max(storedSeq, ...thread.messages.map((m) => m.sequenceNumber));

        let incoming: ChatMessage[];
        if (!hasLocalHistory) {
          // Nothing on this device yet: show the whole stored conversation.
          incoming = thread.messages.map(fromServerMessage);
          setMessages([welcomeMessage, ...incoming]);
        } else {
          // Turns sent from this device are already on screen; only replies from people are new.
          const shown = new Set(localMessages.map((m) => m.id));
          incoming = thread.messages
            .filter((m) => m.senderType === 'AGENT' && !shown.has(`srv-${m.id}`))
            .map(fromServerMessage);
          if (incoming.length) setMessages((prev) => [...prev, ...incoming]);
        }
        localStorage.setItem(keys.seq, String(maxSeq));
        const replies = incoming.filter((m) => m.sender === 'support').length;
        if (replies && !isOpenRef.current && hasLocalHistory) setUnreadSupport((n) => n + replies);
      } catch {
        // Offline or the server is restarting: try again on the next tick.
      } finally {
        if (syncingRef.current === clientScopeKey) syncingRef.current = null;
      }
    },
    [clientScopeKey, welcomeMessage]
  );

  useEffect(() => {
    isOpenRef.current = isOpen;
    if (isOpen) setUnreadSupport(0);
  }, [isOpen]);

  useEffect(() => {
    // Not aborted on cleanup: the request is read-only, and an aborted first call would leave the
    // "already syncing" guard holding back the next one.
    syncThread();
    const tick = () => {
      if (document.visibilityState === 'visible') syncThread();
    };
    const interval = window.setInterval(tick, isOpen ? 10000 : 45000);
    return () => window.clearInterval(interval);
  }, [syncThread, isOpen]);

  // Links such as the "Nova support replied" notification open the assistant with ?chat=open.
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('chat') === 'open') {
      setIsOpen(true);
      params.delete('chat');
      const rest = params.toString();
      navigate({ pathname: location.pathname, search: rest ? `?${rest}` : '' }, { replace: true });
    }
  }, [location.search, location.pathname, navigate]);

  useEffect(() => {
    // The opening screen reads top-down; only a running conversation follows the latest message.
    if (!isOpen || messages.length <= 1) return;
    const last = messages[messages.length - 1];
    const opensPanel =
      last?.sender === 'agent' &&
      (last.cards || []).some((c) => c.card_type === 'PRODUCT_FINDER' || c.card_type === 'RECOMMENDATIONS');
    if (opensPanel) {
      // Tall panels open at their top, so the search box and first picks are in view.
      document
        .querySelector(`[data-message-id="${CSS.escape(String(last.id))}"]`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      scrollToBottom();
    }
  }, [messages, isOpen, isLoading]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const goTo = (path: string) => {
    navigate(path);
    // On phones the assistant covers the page, so step aside to show it.
    if (window.matchMedia('(max-width: 639px)').matches) setIsOpen(false);
  };

  const navigateToProduct = (slugOrId: string | number | undefined) => {
    if (!slugOrId) return;
    goTo(`/products/${slugOrId}`);
  };

  const openProduct = (product: ChatProduct) => navigateToProduct(product.slug || product.id);

  const handleResetChat = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    try {
      // Keep the stored message number so the old thread is not restored into the fresh chat.
      localStorage.removeItem(chatKeys(clientScopeKey).conv);
      localStorage.removeItem(chatKeys(clientScopeKey).msgs);
    } catch {}
    setConversationId(null);
    setMessages([welcomeMessage]);
  };

  /**
   * Listen for 'open-nova-assistant' events (e.g. footer help links); an optional
   * detail.message is sent as the shopper's first question.
   */
  useEffect(() => {
    const handleOpen = (e: Event) => {
      setIsOpen(true);
      const message = (e as CustomEvent<{ message?: string }>).detail?.message;
      if (message) sendMessage(message);
    };
    window.addEventListener('open-nova-assistant', handleOpen);
    return () => window.removeEventListener('open-nova-assistant', handleOpen);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * Listen for external 'open-size-guide' events (e.g. from ProductDetailPage)
   */
  useEffect(() => {
    const handleOpenSizeGuide = (e: any) => {
      setIsOpen(true);
      const detail = e.detail;
      if (detail) {
        const { gender, category, name } = detail;
        let query = 'Size guide';
        if (gender && category) {
          query = `${gender} ${category} size guide`;
        } else if (gender) {
          query = `${gender} size guide`;
        } else if (name) {
          query = `${name} size guide`;
        }
        sendMessage(query);
      } else {
        sendMessage('Size guide');
      }
    };
    window.addEventListener('open-size-guide', handleOpenSizeGuide);
    return () => window.removeEventListener('open-size-guide', handleOpenSizeGuide);
  }, []);

  /**
   * Listen for 'clothing-size-selected' events on the product page
   */
  useEffect(() => {
    const handleSizeSelected = (e: any) => {
      const { size, product } = e.detail || {};
      if (!size) return;
      if (isOpen) {
        const checkMsg: ChatMessage = {
          id: Date.now().toString(),
          sender: 'agent',
          text: `You selected size **${size}**${product?.name ? ` for *${product.name}*` : ''}.\n\nWould you like to check whether **${size}** is the right fit?`,
          actions: [
            { label: `Check Size ${size}`, action: 'FIND_MY_SIZE', style: 'primary' },
            { label: 'View Size Guide', action: product?.gender ? `${product.gender} size guide` : 'Size guide', style: 'secondary' }
          ],
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        };
        setMessages((prev) => [...prev, checkMsg]);
      }
    };
    window.addEventListener('clothing-size-selected', handleSizeSelected);
    return () => window.removeEventListener('clothing-size-selected', handleSizeSelected);
  }, [isOpen]);

  /**
   * 3. SHOW ORDER: Always fetch fresh, live state directly from Spring Boot / PostgreSQL.
   * Never displays stale cached state. Invalidates and updates TanStack Query.
   */
  const handleShowOrder = async (orderId: string | number) => {
    const cleanId = String(orderId).trim();
    if (!cleanId) return;

    setIsLoading(true);
    try {
      // Refresh cache
      queryClient.invalidateQueries({ queryKey: ['order', cleanId] });
      queryClient.invalidateQueries({ queryKey: ['order-actions', cleanId] });

      const detail: MyOrderDetail = await getOrderDetail(cleanId);

      // Store fresh live data in TanStack Query
      queryClient.setQueryData(['order', detail.orderId], detail);
      queryClient.setQueryData(['order', String(detail.id)], detail);

      const ordNum = detail.orderId || `ORD-${detail.id}`;
      const isCancelled = detail.status === 'CANCELLED';

      // Dynamic action buttons from backend
      const dynamicActions: RichAction[] = [];
      const avail = detail.availableActions || [];

      if ((avail.includes('TRACK_ORDER') || ['SHIPPED', 'CONFIRMED', 'PROCESSING', 'PACKED', 'OUT_FOR_DELIVERY'].includes(detail.status)) && !isCancelled) {
        dynamicActions.push({ label: 'Track order', action: `TRACK_${ordNum}`, style: 'primary' });
      }

      if (avail.includes('CANCEL_ORDER') || detail.cancellation?.eligible) {
        dynamicActions.push({ label: 'Cancel order', action: `CANCEL_${ordNum}`, style: 'destructive' });
      }

      if (avail.includes('RETURN_ORDER') || detail.returnInfo?.eligible) {
        dynamicActions.push({ label: 'Return order', action: `RETURN_${ordNum}`, style: 'primary' });
      }

      dynamicActions.push({ label: 'Refresh order', action: `SHOW_ORDER_${ordNum}`, style: 'secondary' });
      dynamicActions.push({ label: 'Contact support', action: 'HUMAN_SUPPORT', style: 'secondary' });

      // Formatted text lines
      const dateStr = detail.orderDate
        ? new Date(detail.orderDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
        : 'Recent';

      const lines = [
        `**Order #${ordNum}**`,
        `• **Order Date:** ${dateStr}`,
        `• **Status:** ${orderStatusLabel(detail.status)}`,
        `• **Total:** ${formatInr(detail.total)}`
      ];

      if (detail.tracking?.available && detail.tracking.trackingNumber) {
        lines.push(`• **Carrier:** ${detail.tracking.carrier || 'Courier'} (${detail.tracking.trackingNumber})`);
        if (detail.tracking.estimatedDeliveryDate) {
          lines.push(`• **Expected Delivery:** ${detail.tracking.estimatedDeliveryDate}`);
        }
      }

      if (detail.cancellation?.status && detail.cancellation.status !== 'NONE') {
        lines.push(`• **Cancellation:** **${detail.cancellation.status}**`);
      }

      if (detail.returnInfo?.eligible) {
        lines.push(`• **Return:** Eligible — **${detail.returnInfo.daysRemaining || 0} days remaining** (Window valid for 14 days from purchase)`);
      } else if (detail.returnInfo?.status && detail.returnInfo.status !== 'NONE') {
        lines.push(`• **Return Status:** **${detail.returnInfo.status}**`);
        if (detail.returnInfo.refundStatus) {
          lines.push(`• **Refund Status:** **${detail.returnInfo.refundStatus}**`);
        }
      }

      const agentMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        sender: 'agent',
        text: lines.join('\n'),
        cards: [
          {
            card_type: 'ORDER_STATUS',
            id: detail.id,
            title: `Order #${ordNum}`,
            subtitle: detail.status,
            price: detail.total,
            data: detail
          }
        ],
        actions: dynamicActions,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };

      setMessages((prev) => [...prev, agentMsg]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          sender: 'agent',
          text: err.message || `Unable to load order #${cleanId}.`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * 5. CANCEL ORDER: Performs transactional cancellation via Spring Boot and updates PostgreSQL.
   */
  /**
   * 5. CANCEL ORDER: Performs transactional cancellation via Spring Boot and updates PostgreSQL.
   */
  const handleConfirmCancellation = async (orderId: string) => {
    // 1. Immediately dismiss modal so it vanishes instantly
    setCancellationPromptOrder(null);
    setIsActionInProgress(true);

    const cleanOrdId = String(orderId).trim();
    const ordNum = cleanOrdId.startsWith('ORD-') ? cleanOrdId : `ORD-${cleanOrdId}`;

    // 2. Remove cancellation & return action buttons immediately from all messages
    setMessages((prev) =>
      prev.map((msg) => {
        let updatedCards = msg.cards;
        let updatedActions = msg.actions;
        if (msg.cards) {
          updatedCards = msg.cards.map((card) => {
            const cardRef = String(card.data?.orderNumber || card.data?.orderId || card.id);
            if (cardRef === cleanOrdId || cardRef === ordNum || String(card.id) === cleanOrdId) {
              return {
                ...card,
                subtitle: 'CANCELLED',
                data: {
                  ...card.data,
                  status: 'CANCELLED',
                  cancellation: {
                    ...card.data?.cancellation,
                    eligible: false,
                    status: 'COMPLETED'
                  },
                  returnInfo: {
                    ...card.data?.returnInfo,
                    eligible: false
                  }
                }
              };
            }
            return card;
          });
        }
        if (msg.actions) {
          updatedActions = msg.actions.filter(
            (act) => !act.action.includes(cleanOrdId) && !act.action.includes(ordNum)
          );
        }
        return { ...msg, cards: updatedCards, actions: updatedActions };
      })
    );

    try {
      const res = await apiCancelOrder(orderId, 'Changed my mind');

      // TanStack Query invalidation
      queryClient.invalidateQueries({ queryKey: ['order', orderId] });
      queryClient.invalidateQueries({ queryKey: ['trackable-orders'] });
      queryClient.invalidateQueries({ queryKey: ['order-actions', orderId] });

      const resolvedOrdNum = res.orderId || ordNum;
      const updatedOrder = res.order;

      const agentMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        sender: 'agent',
        text: `Your order **#${resolvedOrdNum}** has been cancelled successfully.\n\n• **Status:** **CANCELLED**\n• **Cancellation:** **COMPLETED**\n• **Refund:** Initiated to original payment method.`,
        cards: updatedOrder ? [
          {
            card_type: 'ORDER_STATUS',
            id: updatedOrder.id,
            title: `Order #${resolvedOrdNum}`,
            subtitle: 'CANCELLED',
            price: updatedOrder.total,
            data: updatedOrder
          }
        ] : [],
        actions: [
          { label: 'View order', action: `SHOW_ORDER_${resolvedOrdNum}`, style: 'secondary' },
          { label: 'Contact support', action: 'HUMAN_SUPPORT', style: 'secondary' }
        ],
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };

      setMessages((prev) => [...prev, agentMsg]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          sender: 'agent',
          text: `Cancellation failed: ${err.message || 'Please contact customer support.'}`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
    } finally {
      setIsActionInProgress(false);
    }
  };

  /**
   * 9. RETURN ORDER: Submits return request via Spring Boot within 14-day order-date window.
   */
  const handleConfirmReturn = async (orderId: string, reason: string) => {
    // 1. Immediately dismiss modal so it vanishes instantly
    setReturnPromptOrder(null);
    setIsActionInProgress(true);

    const cleanOrdId = String(orderId).trim();
    const ordNum = cleanOrdId.startsWith('ORD-') ? cleanOrdId : `ORD-${cleanOrdId}`;

    try {
      const res = await apiReturnOrder(orderId, { reason });

      // Invalidate queries
      queryClient.invalidateQueries({ queryKey: ['order', orderId] });
      queryClient.invalidateQueries({ queryKey: ['trackable-orders'] });
      queryClient.invalidateQueries({ queryKey: ['order-actions', orderId] });

      const resolvedOrdNum = res.orderId || ordNum;
      const updatedOrder = res.order;
      const newStatus = res.status;

      // Reflect the server's decision on earlier cards for this order and drop stale action buttons
      setMessages((prev) =>
        prev.map((msg) => {
          const updatedCards = msg.cards?.map((card) => {
            const cardRef = String(card.data?.orderNumber || card.data?.orderId || card.id);
            if (cardRef === cleanOrdId || cardRef === resolvedOrdNum || String(card.id) === cleanOrdId) {
              return {
                ...card,
                subtitle: newStatus,
                data: {
                  ...card.data,
                  status: newStatus,
                  returnInfo: { ...card.data?.returnInfo, eligible: false, status: res.returnRequest?.status },
                  cancellation: { ...card.data?.cancellation, eligible: false }
                }
              };
            }
            return card;
          });
          const updatedActions = msg.actions?.filter(
            (act) => !act.action.includes(cleanOrdId) && !act.action.includes(resolvedOrdNum)
          );
          return { ...msg, cards: updatedCards, actions: updatedActions };
        })
      );

      const agentMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        sender: 'agent',
        text: [
          res.message,
          '',
          `• **Order Status:** **${orderStatusLabel(newStatus)}**`,
          res.returnRequest?.reference ? `• **Reference:** ${res.returnRequest.reference}` : '',
          `• **Reason:** ${reason}`
        ].filter((line, idx) => idx === 1 || line).join('\n'),
        cards: updatedOrder ? [
          {
            card_type: 'ORDER_STATUS',
            id: updatedOrder.id,
            title: `Order #${resolvedOrdNum}`,
            subtitle: newStatus,
            price: updatedOrder.total,
            data: updatedOrder
          }
        ] : [],
        actions: [
          { label: 'View order', action: `SHOW_ORDER_${resolvedOrdNum}`, style: 'secondary' },
          { label: 'Contact support', action: 'HUMAN_SUPPORT', style: 'secondary' }
        ],
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };

      setMessages((prev) => [...prev, agentMsg]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          sender: 'agent',
          text: `Return request failed: ${err.message || 'Please contact customer support.'}`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
    } finally {
      setIsActionInProgress(false);
    }
  };

  /**
   * RETURN ORDER FLOW: lists the customer's returnable orders as interactive cards.
   * Eligibility and the ₹5,000 approval rule are decided by the backend.
   */
  const startReturnFlow = async (options: { echoUserMessage?: boolean } = {}) => {
    if (isLoading) return;
    const { echoUserMessage = true } = options;
    const pushAgent = (msg: Omit<ChatMessage, 'id' | 'sender' | 'timestamp'>) =>
      setMessages((prev) => [
        ...prev,
        { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, sender: 'agent', timestamp: nowTime(), ...msg }
      ]);

    if (echoUserMessage) {
      setMessages((prev) => [...prev, { id: Date.now().toString(), sender: 'user', text: 'Return my order', timestamp: nowTime() }]);
    }

    if (!getStoredToken()) {
      pushAgent({
        text: 'Please sign in to request a return. Your eligible orders will appear here once you do.',
        actions: [{ label: 'Sign in', action: 'LOGIN', style: 'primary' }]
      });
      return;
    }

    setIsLoading(true);
    try {
      const orders = await getReturnableOrders();
      if (orders.length === 0) {
        pushAgent({
          text: "You don't have any orders that can be returned right now.\n\nReturns open once an order is being processed, and stay open for 14 days after purchase once it's delivered. Orders that haven't started processing can be cancelled instead.",
          actions: [
            { label: 'Track an order', action: 'TRACK_ORDER', style: 'secondary' },
            { label: 'Return policy', action: 'ASK_RETURN_POLICY', style: 'secondary' }
          ]
        });
        return;
      }
      const eligibleCount = orders.filter((o) => o.returnEligible).length;
      pushAgent({
        text: eligibleCount > 0
          ? `Here ${eligibleCount === 1 ? 'is the order' : `are the ${eligibleCount} orders`} you can return. Orders up to ₹5,000 are approved instantly; larger orders are reviewed by our team first.`
          : 'Returns are already in progress for your recent orders. Here is where each one stands:',
        cards: [{ card_type: 'RETURN_ORDER_LIST', title: 'Returnable orders', data: { orders } }]
      });
    } catch (err: any) {
      pushAgent({
        text: `I couldn't load your orders. ${err?.message || 'Please try again.'}`,
        actions: [{ label: 'Retry', action: 'RETRY_RETURN_FLOW', style: 'primary' }]
      });
    } finally {
      setIsLoading(false);
    }
  };

  /** Applies a submitted return to its card (so the button disables) and posts the server's confirmation. */
  const handleReturnSubmitted = (messageId: string, orderNumber: string, res: ReturnOrderResponse) => {
    const summary = res.returnRequest;
    queryClient.invalidateQueries({ queryKey: ['order', orderNumber] });
    queryClient.invalidateQueries({ queryKey: ['trackable-orders'] });
    queryClient.invalidateQueries({ queryKey: ['order-actions', orderNumber] });

    const details = [
      res.message,
      '',
      `• **Order Status:** **${orderStatusLabel(res.status)}**`,
      summary?.status ? `• **Return Status:** **${returnStatusLabel(summary.status)}**` : '',
      summary?.reference ? `• **Reference:** ${summary.reference}` : '',
      summary?.refundAmount != null ? `• **Refund Amount:** ${formatInr(summary.refundAmount)}` : ''
    ].filter((line, idx) => idx === 1 || line);

    setMessages((prev) => [
      ...prev.map((msg) => {
        if (msg.id !== messageId || !msg.cards) return msg;
        return {
          ...msg,
          cards: msg.cards.map((card) => {
            if (card.card_type !== 'RETURN_ORDER_LIST') return card;
            const orders: ReturnCandidate[] = card.data?.orders || [];
            return {
              ...card,
              data: {
                ...card.data,
                orders: orders.map((o) =>
                  o.orderNumber !== orderNumber
                    ? o
                    : {
                        ...o,
                        status: res.status,
                        returnEligible: false,
                        ineligibleReason: null,
                        returnStatus: summary?.status || 'REQUESTED',
                        returnReference: summary?.reference || null
                      }
                )
              }
            };
          })
        };
      }),
      {
        id: (Date.now() + 1).toString(),
        sender: 'agent',
        text: details.join('\n'),
        actions: [
          { label: 'View order', action: `SHOW_ORDER_${res.orderId || orderNumber}`, style: 'secondary' },
          { label: 'Contact support', action: 'HUMAN_SUPPORT', style: 'secondary' }
        ],
        timestamp: nowTime()
      }
    ]);
  };

  const ACTION_MESSAGE_MAP: Record<string, string> = {
    FIND_MY_SIZE: 'Find My Size',
    SWITCH_TO_WOMEN: 'Switch to Women / Girls',
    SWITCH_TO_MEN: 'Switch to Men / Boys',
    SIZE_CHANGE_CAT: 'Change category',
    VIEW_SIZE_CHART: 'Show size chart',
    SIZE_GENDER_MEN: 'Men / Boys',
    SIZE_GENDER_WOMEN: 'Women / Girls',
    SIZE_AUDIENCE_ADULT: 'Adult',
    SIZE_AUDIENCE_KIDS: 'Kids',
    SIZE_CAT_TOP: 'Tops / Shirts',
    SIZE_CAT_DRESS: 'Dresses',
    SIZE_CAT_JEANS: 'Jeans / Trousers',
    SIZE_CAT_SHIRT: 'Shirt / T-Shirt',
    SIZE_CAT_TROUSER: 'Trousers / Jeans',
    SEARCH_SHIRTS: 'Search shirts',
    RETURN_POLICY: 'Return policy',
    HUMAN_SUPPORT: 'Contact support',
  };

  const handleActionClick = (act: RichAction) => {
    if (act.action === 'RETRY_RETURN_FLOW') {
      startReturnFlow({ echoUserMessage: false });
      return;
    }
    if (act.action === 'LOGIN' || act.label.toLowerCase().includes('sign in')) {
      openAuthModal('login');
      return;
    }
    if (act.action === 'SEARCH_SHIRTS') {
      // Agent "browse" shortcuts open the interactive finder rather than a canned search.
      openFinder(act.label.toLowerCase().includes('shirt') ? { query: 'shirts' } : undefined);
      return;
    }
    if (act.action.startsWith('SHOW_ORDER_')) {
      const ref = act.action.replace('SHOW_ORDER_', '').trim();
      if (ref && ref !== 'ORDER') {
        handleShowOrder(ref);
        return;
      }
      sendMessage('Track my order');
      return;
    }
    if (act.action.startsWith('CANCEL_')) {
      const ref = act.action.replace('CANCEL_', '').trim();
      if (ref && ref !== 'ORDER') {
        setCancellationPromptOrder(ref);
        return;
      }
      sendMessage('Cancel my order');
      return;
    }
    if (act.action.startsWith('RETURN_')) {
      const ref = act.action.replace('RETURN_', '');
      if (ref && ref !== 'POLICY' && ref !== 'ORDER') {
        setReturnPromptOrder({
          orderId: ref,
          daysRemaining: 14,
          returnDeadline: new Date(Date.now() + 14 * 86400000).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
        });
        return;
      }
      sendMessage('Track order');
      return;
    }
    if (act.action.startsWith('TRACK_')) {
      const ref = act.action.replace('TRACK_', '').trim();
      if (ref && ref !== 'ORDER') {
        handleShowOrder(ref);
        return;
      }
      sendMessage('Track my order');
      return;
    }
    if (act.action?.startsWith('SELECT_SIZE_')) {
      const sz = act.action.replace('SELECT_SIZE_', '');
      window.dispatchEvent(new CustomEvent('clothing-select-size', { detail: { size: sz } }));
      sendMessage(`Select ${sz}`);
      return;
    }
    if (act.action && ACTION_MESSAGE_MAP[act.action]) {
      sendMessage(ACTION_MESSAGE_MAP[act.action]);
      return;
    }
    if (act.action?.toLowerCase().endsWith('size guide')) {
      sendMessage(act.action);
      return;
    }
    if (act.action?.startsWith('MEASURE_')) {
      const parts = act.action.replace('MEASURE_', '').toLowerCase().split('_');
      if (parts.length >= 2) {
        const type = parts[0];
        const val = parts[1];
        sendMessage(`My ${type} is ${val} inches`);
        return;
      }
    }
    const cleanLabel = stripEmoji(act.label).trim();
    sendMessage(cleanLabel || act.label);
  };

  // Helper to cleanly render inline markdown (bold text, etc.)
  const renderInlineMarkdown = (raw: string) => {
    if (!raw) return null;
    const parts = raw.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, pIdx) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={pIdx} className="font-semibold text-neutral-900">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return part;
    });
  };

  // Helper to cleanly render formatted text (bold, lists, and markdown tables)
  const renderFormattedText = (text: string) => {
    if (!text) return null;

    const rawLines = text.split('\n');
    const blocks: { type: 'table' | 'lines'; lines: string[] }[] = [];
    let currentTable: string[] = [];
    let currentLines: string[] = [];

    const flushLines = () => {
      if (currentLines.length > 0) {
        blocks.push({ type: 'lines', lines: [...currentLines] });
        currentLines = [];
      }
    };
    const flushTable = () => {
      if (currentTable.length > 0) {
        blocks.push({ type: 'table', lines: [...currentTable] });
        currentTable = [];
      }
    };

    rawLines.forEach((line) => {
      const trimmed = line.trim();
      if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
        flushLines();
        currentTable.push(trimmed);
      } else {
        flushTable();
        currentLines.push(line);
      }
    });
    flushLines();
    flushTable();

    return (
      <div className="space-y-2 leading-relaxed">
        {blocks.map((block, bIdx) => {
          if (block.type === 'table') {
            if (block.lines.length < 2) return null;
            const parseRow = (r: string) =>
              r
                .split('|')
                .slice(1, -1)
                .map((c) => c.trim());

            const headers = parseRow(block.lines[0]);
            const isSep = (r: string) => /^[|\s-:]+$/.test(r);
            const contentRows = block.lines.slice(1).filter((r) => !isSep(r)).map(parseRow);

            return (
              <div
                key={bIdx}
                className="overflow-x-auto my-2 rounded-xl border border-neutral-200 bg-white shadow-2xs"
              >
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead className="bg-neutral-100/90 border-b border-neutral-200 text-neutral-900 font-bold uppercase tracking-wider text-[10px]">
                    <tr>
                      {headers.map((h, hIdx) => (
                        <th key={hIdx} className="px-3 py-2 whitespace-nowrap">
                          {renderInlineMarkdown(h)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {contentRows.map((rowCells, rIdx) => {
                      const isRec = rowCells.some((c) => c.toLowerCase().includes('recommended'));
                      return (
                        <tr
                          key={rIdx}
                          className={`transition-colors ${
                            isRec
                              ? 'bg-neutral-100 font-bold text-black border-l-2 border-l-black'
                              : rIdx % 2 === 1
                              ? 'bg-neutral-50/50 hover:bg-neutral-100/40'
                              : 'bg-white hover:bg-neutral-50/60'
                          }`}
                        >
                          {rowCells.map((cell, cIdx) => (
                            <td key={cIdx} className="px-3 py-1.5 whitespace-nowrap">
                              {renderInlineMarkdown(cell)}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            );
          }

          return (
            <div key={bIdx} className="space-y-1.5">
              {block.lines.map((line, lIdx) => {
                const trimmed = line.trim();
                if (!trimmed) return <div key={lIdx} className="h-1" />;

                // Section Headers
                if (trimmed.startsWith('### ')) {
                  return (
                    <h5 key={lIdx} className="font-bold text-neutral-900 text-xs pt-1 uppercase tracking-wider">
                      {trimmed.replace(/^###\s+/, '')}
                    </h5>
                  );
                }

                const isBullet =
                  trimmed.startsWith('•') ||
                  trimmed.startsWith('-') ||
                  trimmed.startsWith('* ') ||
                  /^\d+\./.test(trimmed);
                const cleanLine = isBullet ? trimmed.replace(/^(?:[•\-\*]|\d+\.|\.)\s*/, '') : trimmed;

                if (isBullet) {
                  return (
                    <div key={lIdx} className="flex items-start gap-2 pl-1 text-neutral-800">
                      <span className="text-neutral-400 font-bold select-none">•</span>
                      <span className="flex-1">{renderInlineMarkdown(cleanLine)}</span>
                    </div>
                  );
                }

                return (
                  <p key={lIdx} className="text-neutral-800">
                    {renderInlineMarkdown(cleanLine)}
                  </p>
                );
              })}
            </div>
          );
        })}
      </div>
    );
  };

  const sendMessage = async (textToSend?: string) => {
    const messageText = (textToSend || input).trim();
    if (!messageText || isLoading) return;

    if (!textToSend) setInput('');

    // Fast-path for explicit Show Order phrasing
    const showMatch = messageText.match(/^(?:show\s+order\s*#?|SHOW_ORDER_)(ORD-[A-Z0-9]+|\d+)/i);
    if (showMatch) {
      const targetId = showMatch[1];
      const userMsg: ChatMessage = {
        id: Date.now().toString(),
        sender: 'user',
        text: messageText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setMessages((prev) => [...prev, userMsg]);
      handleShowOrder(targetId);
      return;
    }

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      sender: 'user',
      text: messageText,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages((prev) => [...prev, userMsg]);
    setIsLoading(true);

    try {
      const token = getStoredToken() || '';
      const agentUrl = import.meta.env.VITE_AI_AGENT_URL || 'http://localhost:8001';

      const response = await fetch(`${agentUrl}/api/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          message: messageText,
          conversation_id: conversationId,
          session_id: clientScopeKey
        })
      });

      if (!response.ok) {
        const errJson = await response.json().catch(() => null);
        const errMsg = errJson?.error?.message || errJson?.message || errJson?.detail;
        if (errMsg) {
          setMessages((prev) => [
            ...prev,
            {
              id: (Date.now() + 1).toString(),
              sender: 'agent',
              text: errMsg,
              actions: errMsg.toLowerCase().includes('sign in')
                ? [{ label: 'Sign in', action: 'LOGIN', style: 'primary' }]
                : [],
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            }
          ]);
          return;
        }
        throw new Error('Network response failed');
      }

      const data = await response.json();
      if (data.conversation_id) {
        setConversationId(data.conversation_id);
        try {
          localStorage.setItem(chatKeys(clientScopeKey).conv, data.conversation_id);
        } catch {}
      }

      let parsedCards: ChatCard[] = [];
      if (Array.isArray(data.cards) && data.cards.length > 0) {
        parsedCards = data.cards;
      } else if (Array.isArray(data.products) && data.products.length > 0) {
        parsedCards = data.products.map((p: any) => ({
          card_type: 'PRODUCT',
          id: p.id,
          title: p.name,
          subtitle: `₹${(p.basePrice || 0).toLocaleString('en-IN')}${p.baseColour ? ` • ${p.baseColour}` : ''}`,
          price: p.basePrice,
          image: p.imageUrl || `/images/${p.id}.jpg`,
          url: `/products/${p.slug || p.id}`,
          slug: p.slug || p.id,
          data: p
        }));
      }

      if (data.order && !parsedCards.some((c) => c.card_type === 'ORDER_STATUS')) {
        parsedCards.push({
          card_type: 'ORDER_STATUS',
          id: data.order.id,
          title: `Order #${data.order.orderNumber || data.order.id}`,
          subtitle: data.order.status,
          data: data.order
        });
      }

      const agentMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        sender: 'agent',
        text: data.message,
        cards: parsedCards,
        actions: data.actions || [],
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };

      setMessages((prev) => [...prev, agentMsg]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          sender: 'agent',
          text: "I can't reach the assistant right now. Please try again in a moment.",
          actions: [{ label: 'Search products instead', action: 'SEARCH_SHIRTS', style: 'secondary' }],
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  /** Shortcuts shown above the composer once a conversation has started. */
  const QUICK_ACTIONS: { id: string; label: string; Icon: typeof Search }[] = [
    { id: 'search', label: 'Search', Icon: Search },
    { id: 'for-you', label: 'For you', Icon: Compass },
    { id: 'track', label: 'Track order', Icon: Truck },
    { id: 'return', label: 'Returns', Icon: Undo2 },
    { id: 'size', label: 'Size guide', Icon: Ruler },
    { id: 'cart', label: 'Bag', Icon: ShoppingBag },
    { id: 'wishlist', label: 'Saved', Icon: Heart }
  ];

  const pushExchange = (userText: string, agent: Omit<ChatMessage, 'id' | 'sender' | 'timestamp'>) => {
    const stamp = Date.now();
    setMessages((prev) => [
      ...prev,
      { id: `${stamp}-u`, sender: 'user', text: userText, timestamp: nowTime() },
      { id: `${stamp}-a`, sender: 'agent', timestamp: nowTime(), ...agent }
    ]);
  };

  /** Opens the interactive catalog finder, optionally pre-filled from a search or chip. */
  const openFinder = (preset?: FinderPreset, userText?: string) => {
    const q = preset?.query?.trim();
    if (q) recordSearch(q);
    pushExchange(userText || (q ? q : preset?.sort === 'newest' ? 'Show me new arrivals' : 'Search products'), {
      text: q
        ? `Here's what we have for "${q}". Refine it below, or tap a piece to see it.`
        : preset?.sort === 'newest'
        ? 'These are the latest pieces in the catalog. Narrow them down below.'
        : 'What are you looking for? Type a few words, or narrow it down by category, occasion, price or colour.',
      cards: [{ card_type: 'PRODUCT_FINDER', title: 'Product finder', data: { preset: preset || {} } }]
    });
  };

  const openRecommendations = () => {
    pushExchange('Recommend something for me', {
      text: 'Here are pieces picked for you. Each one says why it was chosen.',
      cards: [{ card_type: 'RECOMMENDATIONS', title: 'Recommendations' }]
    });
  };

  const handleHelp = (action: HelpAction) => {
    switch (action) {
      case 'track':
        sendMessage('Track my order');
        break;
      case 'return':
        startReturnFlow();
        break;
      case 'size':
        sendMessage('Size guide');
        break;
      case 'cart':
        sendMessage('Show my cart');
        break;
      case 'wishlist':
        sendMessage('Show my wishlist');
        break;
      case 'support':
        sendMessage('Contact support');
        break;
    }
  };

  const handleQuickAction = (id: string) => {
    if (id === 'search') openFinder();
    else if (id === 'for-you') openRecommendations();
    else handleHelp(id as HelpAction);
  };

  // Composer search assist (combobox)
  const typeahead = useTypeahead(input, isOpen && inputFocused && !typeaheadDismissed && !isLoading);
  const typeaheadOpen = typeahead.items.length > 0;
  const [recentCleared, setRecentCleared] = useState(0);

  const selectTypeahead = (item: TypeaheadItem) => {
    setActiveIndex(-1);
    setTypeaheadDismissed(true);
    if (item.kind === 'product') {
      setInput('');
      openProduct(item.product);
      return;
    }
    setInput('');
    openFinder({ query: item.label });
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const count = typeahead.items.length;
    if (typeaheadOpen && e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % count);
      return;
    }
    if (typeaheadOpen && e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => (i <= 0 ? count - 1 : i - 1));
      return;
    }
    if (e.key === 'Escape' && typeaheadOpen) {
      e.preventDefault();
      e.stopPropagation();
      setTypeaheadDismissed(true);
      setActiveIndex(-1);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (typeaheadOpen && activeIndex >= 0 && activeIndex < count) {
        selectTypeahead(typeahead.items[activeIndex]);
        return;
      }
      setTypeaheadDismissed(true);
      sendMessage();
    }
  };

  // Escape closes the assistant when nothing inside it needs the key first.
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || cancellationPromptOrder || returnPromptOrder) return;
      setIsOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, cancellationPromptOrder, returnPromptOrder]);

  const isInitialState = messages.length <= 1;
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  // Prevent floating button from overlapping CartDrawer Checkout CTA or Auth Modal
  if (!isOpen && (isCartOpen || authModalOpen)) {
    return null;
  }

  const actionClass = (act: RichAction) =>
    act.style === 'destructive' || act.action?.startsWith('CANCEL_')
      ? 'border border-[var(--semantic-error)]/40 text-[var(--semantic-error)] hover:bg-[var(--semantic-error-soft)]'
      : act.style === 'primary' || act.action?.startsWith('TRACK_')
      ? 'bg-black text-white border border-black hover:bg-[var(--brand-primary-hover)]'
      : 'border border-[var(--brand-border-strong)] text-black hover:border-black';

  const renderCard = (m: ChatMessage, c: ChatCard, idx: number) => {
    switch (c.card_type) {
      case 'PRODUCT_FINDER':
        return (
          <ProductFinder
            key={idx}
            preset={c.data?.preset}
            onOpenProduct={openProduct}
            onSeeAll={(q) => {
              navigate(q ? `/search?q=${encodeURIComponent(q)}` : '/shop');
              if (window.matchMedia('(max-width: 639px)').matches) setIsOpen(false);
            }}
          />
        );
      case 'RECOMMENDATIONS':
        return <RecommendationsPanel key={idx} onOpenProduct={openProduct} onBrowse={() => openFinder()} />;
      case 'ORDER_STATUS':
        return (
          <OrderStatusCard
            key={idx}
            card={c}
            onShowOrder={(ref) => handleShowOrder(ref)}
            onCancel={(ref) => setCancellationPromptOrder(ref)}
            onReturn={(prompt) => setReturnPromptOrder(prompt)}
          />
        );
      case 'ORDER_CONFIRMATION':
      case 'RETURN_CONFIRMATION': {
        const isReturn = c.card_type === 'RETURN_CONFIRMATION';
        return (
          <div key={idx} className="bg-white rounded-xl border border-[var(--brand-border)] p-3.5 text-[12px] space-y-2">
            <div className="flex justify-between items-center gap-2">
              <span className="text-[13px] font-bold text-black">{c.title}</span>
              <span
                className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${statusToneClasses(
                  isReturn ? 'RETURN_REQUESTED' : 'CONFIRMED'
                )}`}
              >
                {isReturn ? 'Return requested' : 'Confirmed'}
              </span>
            </div>
            <p className="text-[var(--brand-body)]">
              {isReturn ? 'Your return request is in. We will schedule the courier pickup.' : c.subtitle}
            </p>
            {!isReturn && c.price && <p className="text-[14px] font-bold text-black tabular-nums">{formatInr(Number(c.price))}</p>}
            <button
              type="button"
              onClick={() => handleShowOrder(c.id || c.data?.orderNumber || '')}
              className="w-full h-9 rounded-full bg-black text-white text-[12px] font-semibold hover:bg-[var(--brand-primary-hover)] transition-colors"
            >
              View order
            </button>
          </div>
        );
      }
      case 'RETURN_ORDER_LIST':
        return (
          <ReturnOrderList
            key={idx}
            orders={(c.data?.orders as ReturnCandidate[]) || []}
            onSubmitted={(orderNumber, res) => handleReturnSubmitted(m.id, orderNumber, res)}
            onShowOrder={(ref) => handleShowOrder(ref)}
          />
        );
      case 'SIZE_CHART':
        return c.data ? (
          <SizeGuideVisual
            key={idx}
            chart={c.data}
            highlightSize={c.data?.highlightSize || (c as any).highlight_size}
            onSelectSize={selectSize}
            onFindMySizeClick={() => sendMessage('Find My Size')}
            onSendMessage={(txt) => sendMessage(txt)}
          />
        ) : null;
      case 'SIZE_RECOMMENDATION':
        return (
          <SizeRecommendationCard
            key={idx}
            data={c.data}
            chartShownSeparately={!!m.cards?.some((other) => other !== c && other.card_type === 'SIZE_CHART')}
            onSelectSize={selectSize}
            onSendMessage={(txt) => sendMessage(txt)}
          />
        );
      default:
        return null;
    }
  };

  const selectSize = (sz: string) => {
    window.dispatchEvent(new CustomEvent('clothing-select-size', { detail: { size: sz } }));
    sendMessage(`Select ${sz}`);
  };

  /** Cards that need the full panel width (interactive tools, grids). */
  const WIDE_CARDS = ['PRODUCT', 'PRODUCT_FINDER', 'RECOMMENDATIONS', 'RETURN_ORDER_LIST', 'ORDER_STATUS', 'SIZE_CHART', 'SIZE_RECOMMENDATION'];

  return (
    <div
      className={`font-sans ${
        isOpen
          ? 'fixed inset-0 sm:inset-auto sm:bottom-6 sm:right-6 z-50'
          : `fixed right-5 sm:right-6 z-40 ${onProductPage ? 'bottom-24 lg:bottom-6' : 'bottom-5 sm:bottom-6'}`
      }`}
    >
      {/* Launcher: the Nova mark and wordmark, matching the storefront logo */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="group h-14 pl-2 pr-2 sm:pr-5 rounded-full bg-black text-white flex items-center gap-2.5 shadow-[0_12px_32px_rgba(0,0,0,0.18)] hover:bg-[var(--brand-primary-hover)] motion-safe:transition-transform motion-safe:hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2"
          aria-label={
            unreadSupport > 0
              ? `Open Nova shopping assistant, ${unreadSupport} new ${unreadSupport === 1 ? 'reply' : 'replies'} from support`
              : 'Open Nova shopping assistant'
          }
        >
          <span className="relative">
            <NovaMark size="lg" tone="light" />
            {unreadSupport > 0 ? (
              <span
                className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-[var(--color-sale,#b42318)] text-white text-[11px] font-semibold leading-5 text-center ring-2 ring-black tabular-nums"
                aria-hidden="true"
              >
                {unreadSupport}
              </span>
            ) : (
              <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-black" aria-hidden="true" />
            )}
          </span>
          <span className="hidden sm:flex flex-col items-start leading-none">
            <NovaWordmark tone="light" className="h-[22px]" />
            <span className="text-[11px] text-white/65 mt-1">
              {unreadSupport > 0 ? 'New reply from support' : 'Ask anything'}
            </span>
          </span>
        </button>
      )}

      {isOpen && (
        <div
          role="dialog"
          aria-label="Nova shopping assistant"
          className="w-full h-full sm:w-[420px] sm:h-[680px] sm:max-h-[calc(100vh-48px)] bg-white sm:border sm:border-[var(--brand-border-strong)] sm:rounded-2xl shadow-[0_12px_32px_rgba(0,0,0,0.12)] flex flex-col overflow-hidden relative motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-3 motion-safe:duration-200"
        >
          {/* Header */}
          <header className="h-16 flex-shrink-0 px-4 flex items-center justify-between border-b border-[var(--brand-border)] bg-white">
            <div className="flex items-center gap-2.5 min-w-0">
              <NovaMark size="md" />
              <div className="min-w-0">
                <NovaWordmark className="h-[22px]" />
                <p className="text-[11px] text-[var(--brand-muted)] flex items-center gap-1.5 -mt-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                  Shopping assistant
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleResetChat}
                title="Start a new conversation"
                aria-label="Start a new conversation"
                className="h-9 px-2.5 rounded-full text-[12px] font-medium text-[var(--brand-body)] hover:text-black hover:bg-[var(--brand-canvas-soft)] flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black"
              >
                <RotateCcw className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                <span className="hidden sm:inline">New chat</span>
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close assistant"
                className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--brand-body)] hover:text-black hover:bg-[var(--brand-canvas-soft)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black"
              >
                <X className="w-5 h-5" strokeWidth={1.75} />
              </button>
            </div>
          </header>

          {/* Conversation */}
          <div role="log" aria-live="polite" aria-label="Conversation" className="flex-1 overflow-y-auto px-4 py-4 space-y-5 bg-white">
            {isInitialState ? (
              <ChatHome
                firstName={user?.firstName}
                cartCount={cartCount}
                savedCount={wishlist.length}
                disabled={isLoading}
                onSearch={(preset) => openFinder(preset)}
                onRecommend={openRecommendations}
                onHelp={handleHelp}
                onOpenProduct={openProduct}
                onNavigate={goTo}
              />
            ) : (
              messages.map((m) => {
                const productCards = (m.cards || []).filter((c) => c.card_type === 'PRODUCT');
                const otherCards = (m.cards || []).filter((c) => c.card_type !== 'PRODUCT');
                const text = m.sender === 'agent' ? stripEmoji(m.text || '') : m.text;
                const wide = (m.cards || []).some((c) => WIDE_CARDS.includes(c.card_type));

                if (m.sender === 'support') {
                  return (
                    <div key={m.id} data-message-id={m.id} className="flex gap-2.5 items-start scroll-mt-3">
                      <span
                        className="mt-0.5 w-6 h-6 rounded-full bg-white border border-[var(--color-line-strong,#cfccc6)] flex items-center justify-center shrink-0"
                        aria-hidden="true"
                      >
                        <Headset className="w-3.5 h-3.5 text-black" strokeWidth={1.75} />
                      </span>
                      <div className="flex-1 min-w-0 max-w-[88%]">
                        <span className="block text-[11px] font-medium text-[#1f1f1f] mb-1 px-1">
                          {m.author || 'Nova support'} <span className="text-[var(--brand-subtle)] font-normal">· Nova support</span>
                        </span>
                        <div className="inline-block max-w-full bg-white border border-[var(--color-line,#e7e5e1)] px-3.5 py-2.5 rounded-2xl rounded-tl-md text-[14px] leading-relaxed text-[#1f1f1f]">
                          <p className="whitespace-pre-wrap break-words">{m.text}</p>
                        </div>
                        <span className="block text-[10px] text-[var(--brand-subtle)] px-1 mt-1 tabular-nums">{m.timestamp}</span>
                      </div>
                    </div>
                  );
                }

                if (m.sender === 'user') {
                  return (
                    <div key={m.id} className="flex flex-col items-end">
                      <div className="max-w-[85%] bg-black text-white px-3.5 py-2.5 rounded-2xl rounded-br-md text-[14px] leading-relaxed">
                        <p className="whitespace-pre-wrap break-words">{text}</p>
                      </div>
                      <span className="text-[10px] text-[var(--brand-subtle)] mt-1 px-1 tabular-nums">{m.timestamp}</span>
                    </div>
                  );
                }

                return (
                  <div key={m.id} data-message-id={m.id} className="flex gap-2.5 items-start scroll-mt-3">
                    <NovaMark size="xs" className="mt-0.5" />
                    <div className={`flex-1 min-w-0 space-y-2.5 ${wide ? '' : 'max-w-[88%]'}`}>
                      {text && (
                        <div className="inline-block max-w-full bg-[var(--brand-canvas-soft)] px-3.5 py-2.5 rounded-2xl rounded-tl-md text-[14px] leading-relaxed text-[#1f1f1f]">
                          {renderFormattedText(text)}
                        </div>
                      )}

                      {productCards.length > 0 && (
                        <ChatProductGrid products={productCards.map((c) => ({ product: fromAgentCard(c) }))} onOpen={openProduct} />
                      )}

                      {otherCards.map((c, idx) => renderCard(m, c, idx))}

                      {m.actions && m.actions.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {m.actions.map((act, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => handleActionClick(act)}
                              disabled={isLoading}
                              className={`h-9 px-3.5 rounded-full text-[12px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-1 disabled:opacity-50 ${actionClass(act)}`}
                            >
                              {stripEmoji(act.label).trim() || act.label}
                            </button>
                          ))}
                        </div>
                      )}
                      <span className="block text-[10px] text-[var(--brand-subtle)] px-1 tabular-nums">{m.timestamp}</span>
                    </div>
                  </div>
                );
              })
            )}

            {isLoading && (
              <div className="flex gap-2.5 items-center" role="status" aria-label="Nova is working on it">
                <NovaMark size="xs" />
                <div className="flex items-center gap-1 bg-[var(--brand-canvas-soft)] px-3.5 py-3 rounded-2xl rounded-tl-md">
                  <span className="w-1.5 h-1.5 rounded-full bg-black/70 motion-safe:animate-bounce [animation-delay:-0.3s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-black/70 motion-safe:animate-bounce [animation-delay:-0.15s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-black/70 motion-safe:animate-bounce" />
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Cancel order confirmation */}
          {cancellationPromptOrder && (
            <div className="absolute inset-0 bg-black/45 flex items-end sm:items-center justify-center p-4 z-50" role="alertdialog" aria-modal="true" aria-labelledby="nova-cancel-title">
              <div className="bg-white rounded-2xl p-5 w-full max-w-[360px] space-y-4">
                <div className="flex items-start gap-3">
                  <span className="w-10 h-10 rounded-full bg-[var(--semantic-error-soft)] text-[var(--semantic-error)] flex items-center justify-center flex-shrink-0">
                    <AlertTriangle className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <div>
                    <h4 id="nova-cancel-title" className="text-[15px] font-bold text-black">
                      Cancel order #{cancellationPromptOrder}?
                    </h4>
                    <p className="text-[13px] text-[var(--brand-body)] mt-1">
                      The order will be cancelled and a refund issued to your original payment method. This can't be undone.
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    autoFocus
                    disabled={isActionInProgress}
                    onClick={() => setCancellationPromptOrder(null)}
                    className="flex-1 h-11 rounded-full border border-[var(--brand-border-strong)] text-[13px] font-semibold hover:border-black"
                  >
                    Keep order
                  </button>
                  <button
                    type="button"
                    disabled={isActionInProgress}
                    onClick={() => handleConfirmCancellation(cancellationPromptOrder)}
                    className="flex-1 h-11 rounded-full bg-[var(--semantic-error)] text-white text-[13px] font-semibold hover:opacity-90 disabled:opacity-50"
                  >
                    {isActionInProgress ? 'Cancelling...' : 'Cancel order'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Return reason & confirmation */}
          {returnPromptOrder && (
            <div className="absolute inset-0 bg-black/45 flex items-end sm:items-center justify-center p-4 z-50" role="dialog" aria-modal="true" aria-labelledby="nova-return-title">
              <div className="bg-white rounded-2xl p-5 w-full max-w-[360px] space-y-4">
                <div>
                  <h4 id="nova-return-title" className="text-[15px] font-bold text-black">
                    Return order #{returnPromptOrder.orderId}
                  </h4>
                  <p className="text-[13px] text-[var(--brand-body)] mt-1">
                    Orders up to ₹5,000 are approved straight away; larger ones are reviewed by our team.
                  </p>
                </div>
                <label className="block space-y-1.5">
                  <span className="text-[12px] font-semibold text-black">Reason for return</span>
                  <select
                    value={selectedReturnReason}
                    onChange={(e) => setSelectedReturnReason(e.target.value)}
                    className="w-full h-11 border border-[var(--brand-border-strong)] rounded-lg px-3 text-base sm:text-sm bg-white focus:outline-none focus:border-black focus:ring-1 focus:ring-black"
                  >
                    {RETURN_REASONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={isActionInProgress}
                    onClick={() => setReturnPromptOrder(null)}
                    className="flex-1 h-11 rounded-full border border-[var(--brand-border-strong)] text-[13px] font-semibold hover:border-black"
                  >
                    Go back
                  </button>
                  <button
                    type="button"
                    disabled={isActionInProgress}
                    onClick={() => handleConfirmReturn(returnPromptOrder.orderId, selectedReturnReason)}
                    className="flex-1 h-11 rounded-full bg-black text-white text-[13px] font-semibold hover:bg-[var(--brand-primary-hover)] disabled:opacity-50"
                  >
                    {isActionInProgress ? 'Submitting...' : 'Request return'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Composer */}
          <div className="flex-shrink-0 border-t border-[var(--brand-border)] bg-white px-3 pt-2.5 pb-3 space-y-2">
            {!isInitialState && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar" role="toolbar" aria-label="Shortcuts">
                {QUICK_ACTIONS.map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleQuickAction(id)}
                    disabled={isLoading}
                    className="h-8 px-3 rounded-full border border-[var(--brand-border)] text-[12px] font-medium text-[var(--brand-body)] whitespace-nowrap flex items-center gap-1.5 hover:border-black hover:text-black transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black disabled:opacity-50"
                  >
                    <Icon className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    {label}
                  </button>
                ))}
              </div>
            )}

            <div className="relative">
              {typeaheadOpen && (
                <SearchTypeahead
                  key={recentCleared}
                  id={typeaheadId}
                  items={typeahead.items}
                  activeIndex={activeIndex}
                  onSelect={selectTypeahead}
                  onHover={setActiveIndex}
                  onClearRecent={() => {
                    clearRecentSearches();
                    setRecentCleared((n) => n + 1);
                  }}
                />
              )}
              <div className="flex items-center gap-2 h-12 pl-4 pr-1.5 rounded-xl border border-[var(--brand-border-strong)] focus-within:border-black focus-within:ring-1 focus-within:ring-black transition-colors">
                <input
                  ref={inputRef}
                  type="text"
                  role="combobox"
                  aria-expanded={typeaheadOpen}
                  aria-controls={typeaheadOpen ? typeaheadId : undefined}
                  aria-activedescendant={typeaheadOpen && activeIndex >= 0 ? `${typeaheadId}-${activeIndex}` : undefined}
                  aria-autocomplete="list"
                  aria-label="Message Nova"
                  value={input}
                  onChange={(e) => {
                    setInput(e.target.value);
                    setTypeaheadDismissed(false);
                    setActiveIndex(-1);
                  }}
                  onFocus={() => setInputFocused(true)}
                  onBlur={() => setInputFocused(false)}
                  onKeyDown={handleComposerKeyDown}
                  placeholder="Search products or ask about an order"
                  className="flex-1 min-w-0 bg-transparent text-base sm:text-[14px] placeholder:text-[var(--brand-subtle)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setTypeaheadDismissed(true);
                    sendMessage();
                  }}
                  disabled={isLoading || !input.trim()}
                  aria-label="Send message"
                  className="w-9 h-9 rounded-lg bg-black text-white flex items-center justify-center hover:bg-[var(--brand-primary-hover)] disabled:bg-[var(--brand-border)] disabled:text-[var(--brand-subtle)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-1"
                >
                  <ArrowUp className="w-4 h-4" strokeWidth={2} />
                </button>
              </div>
            </div>
            <p className="text-[10px] text-center text-[var(--brand-subtle)]">Prices, stock and orders are live from our store.</p>
          </div>
        </div>
      )}
    </div>
  );
};
