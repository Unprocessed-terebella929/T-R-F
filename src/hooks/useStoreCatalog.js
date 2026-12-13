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
const MAX_SIGNATURES = 50;

function randomOrderCode() {
  const arr = new Uint32Array(1);
  globalThis.crypto.getRandomValues(arr);
  return ORDER_CODE_MIN + (arr[0] % ORDER_CODE_SPAN);
}

function buildOrder(cart, paymentInfo) {
  const total = cart.reduce((sum, item) => sum + Number(item.price || 0), 0);
  const code = randomOrderCode();
  return {
    id: `TR-2026-${code}`,
    date: new Date().toISOString().split('T')[0],
    amount: total,
    paymentMethod: paymentInfo?.paymentMethod || 'Mobile Money',
    depositId: paymentInfo?.depositId || '',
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

  return {
    products,
    orders,
    signatures,
    saveProducts,
    addSignature,
    ...cartApi
  };
}
