import { useEffect, useState } from 'react';
import {
  STORAGE_KEYS,
  readStorage,
  writeStorage
} from '../security/vaultCore.js';
import {
  pullPublishedState,
  pushClientEvent
} from '../security/bridgeClient.js';

const BRIDGE_SYNC_INTERVAL_MS = 2500;
const BRIDGE_JITTER_MS = 450;
const ORDER_CODE_MIN = 1000;
const ORDER_CODE_SPAN = 9000;
const MAX_SIGNATURES = 100;
const PRESENCE_TAG_KEY = 'trf_session_tag_v1';
const LIVE_CHANNEL_NAME = 'trf_live_sync_v1';

function randomOrderCode() {
  const arr = new Uint32Array(1);
  globalThis.crypto.getRandomValues(arr);
  return ORDER_CODE_MIN + (arr[0] % ORDER_CODE_SPAN);
}

function getSessionTag() {
  try {
    let tag = window.sessionStorage.getItem(PRESENCE_TAG_KEY);
    if (!tag) {
      const arr = new Uint32Array(1);
      globalThis.crypto.getRandomValues(arr);
      tag = `S-${((arr[0] % 900000) + 100000).toString(36).toUpperCase()}`;
      window.sessionStorage.setItem(PRESENCE_TAG_KEY, tag);
    }
    return tag;
  } catch {
    return 'S-VISITE';
  }
}

function readBuyerSnapshot() {
  try {
    const raw = JSON.parse(
      window.localStorage.getItem('trf_buyer_profile_v1') || '{}'
    );
    return {
      name: String(raw?.name || '').trim(),
      phone: String(raw?.phone || '').trim()
    };
  } catch {
    return { name: '', phone: '' };
  }
}

function normalizeSystemHalt(halt) {
  if (!halt || !halt.active) {
    return null;
  }
  const until = Number(halt.until || 0);
  if (until > 0 && Date.now() >= until) {
    return null;
  }
  return {
    active: true,
    until,
    startedAt: halt.startedAt || null,
    durationMinutes: Number(halt.durationMinutes || 0),
    reason: String(
      halt.reason || 'Interruption temporaire décidée par la Direction.'
    )
  };
}

function buildOrder(cart, paymentInfo) {
  const total = cart.reduce((sum, item) => sum + Number(item.price || 0), 0);
  const code = randomOrderCode();
  const savedBuyer = readBuyerSnapshot();
  const customer = paymentInfo?.customer || savedBuyer.name || '';
  const phone = paymentInfo?.phone || savedBuyer.phone || '';
  const depositId = paymentInfo?.depositId || '';
  const items = cart.map((c) => ({
    id: c.id || '',
    title: c.title || '',
    price: Number(c.price || 0),
    supplier: c.supplier || '',
    ownerKeyId: c.ownerKeyId || c.markedBy || '',
    tracerId: c.tracerId || ''
  }));
  const itemsSummary = items
    .map((it) => it.title)
    .filter(Boolean)
    .join(', ')
    .slice(0, 240);

  return {
    id: `TR-2026-${code}`,
    date: new Date().toISOString().split('T')[0],
    createdAt: new Date().toISOString(),
    customer,
    phone,
    amount: total,
    totalUsd: total,
    paymentMethod: paymentInfo?.paymentMethod || 'Mobile Money',
    operator: paymentInfo?.paymentMethod || 'Mobile Money',
    depositId,
    paymentId: depositId,
    confirmed: Boolean(depositId),
    status: depositId ? 'confirme' : 'a_confirmer',
    items,
    itemsSummary,
    departed: false,
    arrived: false,
    step: 1
  };
}

function applyBridgePayload(payload, setters) {
  if (Array.isArray(payload.products)) {
    setters.setProducts(payload.products);
    writeStorage(STORAGE_KEYS.PRODUCTS, payload.products);
  }
  if (Array.isArray(payload.orders)) {
    setters.setOrders(payload.orders);
    writeStorage(STORAGE_KEYS.ORDERS, payload.orders);
  }
  if (Array.isArray(payload.signatures)) {
    setters.setSignatures(payload.signatures);
    writeStorage(STORAGE_KEYS.SIGNATURES, payload.signatures);
  }
  if ('systemHalt' in payload) {
    const activeHalt = normalizeSystemHalt(payload.systemHalt);
    setters.setSystemHalt(activeHalt);
    writeStorage(STORAGE_KEYS.SYSTEM_HALT, activeHalt);
  }
  if (typeof payload.sealed === 'boolean') {
    writeStorage(STORAGE_KEYS.SEALED, payload.sealed);
  }
}

function usePresenceTrace() {
  useEffect(() => {
    const sessionTag = getSessionTag();
    const enteredKey = `${PRESENCE_TAG_KEY}_entered`;
    try {
      if (!window.sessionStorage.getItem(enteredKey)) {
        window.sessionStorage.setItem(enteredKey, '1');
        pushClientEvent('presence', {
          kind: 'entree',
          actor: `Visiteur (${sessionTag})`,
          sessionTag,
          path: window.location.pathname || '/'
        });
      }
    } catch {
      // ignore storage errors
    }

    const onLeave = () => {
      pushClientEvent('presence', {
        kind: 'sortie',
        actor: `Visiteur (${sessionTag})`,
        sessionTag,
        path: window.location.pathname || '/'
      });
    };
    window.addEventListener('pagehide', onLeave);
    return () => window.removeEventListener('pagehide', onLeave);
  }, []);
}

function useBridgeSync(setProducts, setOrders, setSignatures, setSystemHalt) {
  useEffect(() => {
    let active = true;
    const setters = { setProducts, setOrders, setSignatures, setSystemHalt };

    const syncNow = async () => {
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'hidden'
      ) {
        return null;
      }
      try {
        const payload = await pullPublishedState();
        if (active && payload && !payload.unchanged) {
          applyBridgePayload(payload, setters);
        }
      } catch {
        return null;
      }
      return null;
    };

    syncNow();
    const onFocus = () => {
      if (document.visibilityState === 'visible') {
        syncNow();
      }
    };

    let bc = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        bc = new BroadcastChannel(LIVE_CHANNEL_NAME);
        bc.onmessage = (ev) => {
          if (!active) return;
          if (ev.data?.payload) {
            applyBridgePayload(ev.data.payload, setters);
          } else {
            syncNow();
          }
        };
      } catch {
        bc = null;
      }
    }

    const interval =
      BRIDGE_SYNC_INTERVAL_MS + Math.floor(Math.random() * BRIDGE_JITTER_MS);
    window.addEventListener('focus', syncNow);
    document.addEventListener('visibilitychange', onFocus);
    const timer = window.setInterval(syncNow, interval);
    return () => {
      active = false;
      window.removeEventListener('focus', syncNow);
      document.removeEventListener('visibilitychange', onFocus);
      window.clearInterval(timer);
      bc?.close();
    };
  }, [setProducts, setOrders, setSignatures, setSystemHalt]);
}

function useCartAndOrders(orders, setOrders, isHalted) {
  const [cart, setCart] = useState(() => readStorage(STORAGE_KEYS.CART, []));

  const addToCart = (item) => {
    if (isHalted) return;
    const next = [...cart, item];
    setCart(next);
    writeStorage(STORAGE_KEYS.CART, next);
  };
  const removeFromCart = (index) => {
    const next = cart.filter((_, i) => i !== index);
    setCart(next);
    writeStorage(STORAGE_KEYS.CART, next);
  };
  const completeOrder = (paymentInfo) => {
    if (isHalted) return;
    const order = buildOrder(cart, paymentInfo);
    const next = [order, ...orders];
    setOrders(next);
    writeStorage(STORAGE_KEYS.ORDERS, next);
    setCart([]);
    writeStorage(STORAGE_KEYS.CART, []);
    pushClientEvent('order', order);
  };
  return { cart, addToCart, removeFromCart, completeOrder };
}

export function useStoreState() {
  const [products, setProducts] = useState(() =>
    readStorage(STORAGE_KEYS.PRODUCTS, [])
  );
  const [orders, setOrders] = useState(() =>
    readStorage(STORAGE_KEYS.ORDERS, [])
  );
  const [signatures, setSignatures] = useState(() =>
    readStorage(STORAGE_KEYS.SIGNATURES, [])
  );
  const [systemHalt, setSystemHalt] = useState(() =>
    normalizeSystemHalt(readStorage(STORAGE_KEYS.SYSTEM_HALT, null))
  );

  useEffect(() => {
    if (!systemHalt?.until) return undefined;
    const remaining = systemHalt.until - Date.now();
    if (remaining <= 0) {
      setSystemHalt(null);
      writeStorage(STORAGE_KEYS.SYSTEM_HALT, null);
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setSystemHalt(null);
      writeStorage(STORAGE_KEYS.SYSTEM_HALT, null);
    }, Math.min(remaining + 250, 2147483647));
    return () => window.clearTimeout(timer);
  }, [systemHalt?.until]);

  const isHalted = Boolean(normalizeSystemHalt(systemHalt));

  usePresenceTrace();
  useBridgeSync(setProducts, setOrders, setSignatures, setSystemHalt);
  const cartApi = useCartAndOrders(orders, setOrders, isHalted);

  const saveProducts = (next) => {
    setProducts(next);
    writeStorage(STORAGE_KEYS.PRODUCTS, next);
  };
  const addSignature = (entry) => {
    if (isHalted) return false;
    const next = [entry, ...signatures].slice(0, MAX_SIGNATURES);
    setSignatures(next);
    writeStorage(STORAGE_KEYS.SIGNATURES, next);
    pushClientEvent('signature', entry);
    return true;
  };
  const voteSignature = (proposalId, voterId) => {
    if (isHalted || !proposalId || !voterId) return;
    const next = signatures.map((s) => {
      if (s.id !== proposalId) return s;
      const prev = Array.isArray(s.voters) ? s.voters : [];
      if (prev.includes(voterId)) return s;
      const voters = [...prev, voterId];
      return {
        ...s,
        voters,
        votes: Math.max((Number(s.votes) || 1) + 1, voters.length)
      };
    });
    setSignatures(next);
    writeStorage(STORAGE_KEYS.SIGNATURES, next);
    pushClientEvent('vote', { proposalId, voterId });
  };

  const trackProductUse = (item, action = '3d_room') => {
    if (!item?.id) return;
    const sessionTag = getSessionTag();
    pushClientEvent('product-use', {
      productId: item.id,
      productTitle: item.title || '',
      tracerId: item.tracerId || '',
      action,
      actor: `Visiteur (${sessionTag})`
    });
  };

  const reportPaymentIncident = (details) => {
    pushClientEvent('payment-incident', details);
  };

  return {
    products,
    orders,
    signatures,
    systemHalt,
    isHalted,
    saveProducts,
    addSignature,
    voteSignature,
    trackProductUse,
    reportPaymentIncident,
    ...cartApi
  };
}
