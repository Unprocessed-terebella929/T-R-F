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

const BRIDGE_SYNC_INTERVAL_MS = 30000;
const BRIDGE_JITTER_MS = 5000;
const ORDER_CODE_MIN = 1000;
const ORDER_CODE_SPAN = 9000;
const MAX_SIGNATURES = 80;
const PRESENCE_TAG_KEY = 'trf_session_tag_v1';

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
      tag = `S-${(arr[0] % 900000 + 100000).toString(36).toUpperCase()}`;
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
    supplier: c.supplier || ''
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

function useBridgeSync(setProducts, setOrders, setSignatures) {
  useEffect(() => {
    let active = true;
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
          applyBridgePayload(payload, { setProducts, setOrders, setSignatures });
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
    };
  }, [setProducts, setOrders, setSignatures]);
}

function useCartAndOrders(orders, setOrders) {
  const [cart, setCart] = useState(() => readStorage(STORAGE_KEYS.CART, []));

  const addToCart = (item) => {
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

  usePresenceTrace();
  useBridgeSync(setProducts, setOrders, setSignatures);
  const cartApi = useCartAndOrders(orders, setOrders);

  const saveProducts = (next) => {
    setProducts(next);
    writeStorage(STORAGE_KEYS.PRODUCTS, next);
  };
  const addSignature = (entry) => {
    const next = [entry, ...signatures].slice(0, MAX_SIGNATURES);
    setSignatures(next);
    writeStorage(STORAGE_KEYS.SIGNATURES, next);
    pushClientEvent('signature', entry);
  };
  const voteSignature = (proposalId, voterId) => {
    if (!proposalId || !voterId) return;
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

  return {
    products,
    orders,
    signatures,
    saveProducts,
    addSignature,
    voteSignature,
    ...cartApi
  };
}
