import React, { createContext, useContext, useState, useEffect } from "react";
import { Product, CartItem, Address, ActiveOrder } from "../types";
import { INITIAL_PRODUCTS, SAVED_ADDRESSES, transformSiteProduct } from "../data/catalog";

interface AppContextType {
  products: Product[];
  cart: CartItem[];
  cartCount: number;
  cartTotal: number;
  addToCart: (product: Product) => void;
  removeFromCart: (productId: string) => void;
  updateQty: (productId: string, qty: number) => void;
  clearCart: () => void;
  getItemQty: (productId: string) => number;
  
  // Navigation & View
  activeTab: "home" | "categories" | "buzz" | "projects" | "orders";
  setActiveTab: (tab: "home" | "categories" | "buzz" | "projects" | "orders") => void;
  activeCategory: string;
  setActiveCategory: (cat: string) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;

  // Address & Location
  selectedAddress: Address;
  setSelectedAddress: (addr: Address) => void;
  savedAddresses: Address[];
  addressModalOpen: boolean;
  setAddressModalOpen: (open: boolean) => void;

  // Cart Drawer
  isCartDrawerOpen: boolean;
  setIsCartDrawerOpen: (open: boolean) => void;

  // Active Orders
  activeOrder: ActiveOrder | null;
  placeQuickOrder: () => Promise<void>;

  // Site Catalog Sync Status
  isLoadingCatalog: boolean;
  catalogCount: number;
  connectedSource: string;
}

const AppContext = createContext<AppContextType | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [isLoadingCatalog, setIsLoadingCatalog] = useState<boolean>(true);
  const [catalogCount, setCatalogCount] = useState<number>(INITIAL_PRODUCTS.length);
  const [connectedSource, setConnectedSource] = useState<string>("bundled");

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem("gorobo_app_cart");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [activeTab, setActiveTab] = useState<"home" | "categories" | "buzz" | "projects" | "orders">("home");
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const [savedAddresses] = useState<Address[]>(SAVED_ADDRESSES);
  const [selectedAddress, setSelectedAddress] = useState<Address>(SAVED_ADDRESSES[0]);
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [isCartDrawerOpen, setIsCartDrawerOpen] = useState(false);

  const [activeOrder, setActiveOrder] = useState<ActiveOrder | null>(() => {
    try {
      const saved = localStorage.getItem("gorobo_app_active_order");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  // Sync cart to localStorage
  useEffect(() => {
    try {
      localStorage.setItem("gorobo_app_cart", JSON.stringify(cart));
    } catch {}
  }, [cart]);

  // Sync active order to localStorage
  useEffect(() => {
    try {
      if (activeOrder) {
        localStorage.setItem("gorobo_app_active_order", JSON.stringify(activeOrder));
      } else {
        localStorage.removeItem("gorobo_app_active_order");
      }
    } catch {}
  }, [activeOrder]);

  // Live Sync with Site Database Catalog (/api/gorobo/items)
  useEffect(() => {
    let isMounted = true;

    async function loadSiteCatalog() {
      try {
        setIsLoadingCatalog(true);
        // Supports Vite proxy (/api/...) and direct backend fallback
        const apiUrl = window.location.port === "3001" 
          ? "/api/gorobo/items" 
          : `http://${window.location.hostname}:3000/api/gorobo/items`;

        const res = await fetch(apiUrl);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();

        if (data.success && Array.isArray(data.items) && isMounted) {
          const transformed = data.items.map(transformSiteProduct);

          // Keep curated instant hero products at top, append full catalog from site
          const existingIds = new Set(INITIAL_PRODUCTS.map((p) => p.id));
          const siteOnlyItems = transformed.filter((p: Product) => !existingIds.has(p.id));
          const merged = [...INITIAL_PRODUCTS, ...siteOnlyItems];

          setProducts(merged);
          setCatalogCount(merged.length);
          setConnectedSource(data.source || "supabase");
          console.log(`[GoRoBo-App] Connected ${merged.length} components from website (${data.source})`);
        }
      } catch (err: any) {
        console.warn("[GoRoBo-App] Catalog sync error (falling back to initial components):", err.message);
      } finally {
        if (isMounted) setIsLoadingCatalog(false);
      }
    }

    loadSiteCatalog();

    return () => {
      isMounted = false;
    };
  }, []);

  const addToCart = (product: Product) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id ? { ...item, qty: item.qty + 1 } : item
        );
      }
      return [...prev, { product, qty: 1 }];
    });
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const updateQty = (productId: string, qty: number) => {
    if (qty <= 0) {
      removeFromCart(productId);
      return;
    }
    setCart((prev) =>
      prev.map((item) => (item.product.id === productId ? { ...item, qty } : item))
    );
  };

  const clearCart = () => {
    setCart([]);
  };

  const getItemQty = (productId: string) => {
    const item = cart.find((i) => i.product.id === productId);
    return item ? item.qty : 0;
  };

  const cartCount = cart.reduce((sum, item) => sum + item.qty, 0);
  const cartTotal = cart.reduce((sum, item) => sum + item.product.price * item.qty, 0);

  const placeQuickOrder = async () => {
    let trackingCode = `GRB-BZ${Math.floor(1000 + Math.random() * 9000)}`;
    let orderId = `ord_${Date.now()}`;

    // Send order to website backend database
    try {
      const apiUrl = window.location.port === "3001" 
        ? "/api/gorobo/orders" 
        : `http://${window.location.hostname}:3000/api/gorobo/orders`;

      const orderPayload = {
        name: "GoRoBo Mobile App User",
        phone: "+91 98401 22334",
        deliveryMode: "buzz" as const,
        doorstepAddress: `${selectedAddress.addressLine}, ${selectedAddress.area}, ${selectedAddress.city} - ${selectedAddress.pincode}`,
        notes: "10-Minute Instant Dark Store Dispatch",
        items: cart.map((c) => ({
          itemId: c.product.id,
          name: c.product.name,
          quantity: c.qty,
          price: c.product.price,
        })),
      };

      const res = await fetch(apiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(orderPayload),
      });

      if (res.ok) {
        const orderData = await res.json();
        if (orderData.order) {
          orderId = orderData.order.id || orderId;
          trackingCode = orderData.order.tracking_number || trackingCode;
        }
      }
    } catch (err: any) {
      console.warn("[GoRoBo-App] Backend order recording:", err.message);
    }

    const newOrder: ActiveOrder = {
      id: orderId,
      trackingNumber: trackingCode,
      items: [...cart],
      total: cartTotal + 4, // 4 INR packaging
      placedAt: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
      etaMins: selectedAddress.etaMins,
      riderName: "Karthik R. (Hero Electric)",
      riderPhone: "+91 98401 88291",
      riderVehicle: "TN 02 BV 4821",
      status: "confirmed",
    };

    setActiveOrder(newOrder);
    clearCart();
    setIsCartDrawerOpen(false);
    setActiveTab("orders");

    // Rider status timeline simulation
    setTimeout(() => {
      setActiveOrder((prev) => (prev ? { ...prev, status: "packing" } : null));
    }, 4000);

    setTimeout(() => {
      setActiveOrder((prev) => (prev ? { ...prev, status: "on_the_way" } : null));
    }, 10000);
  };

  return (
    <AppContext.Provider
      value={{
        products,
        cart,
        cartCount,
        cartTotal,
        addToCart,
        removeFromCart,
        updateQty,
        clearCart,
        getItemQty,
        activeTab,
        setActiveTab,
        activeCategory,
        setActiveCategory,
        searchQuery,
        setSearchQuery,
        selectedAddress,
        setSelectedAddress,
        savedAddresses,
        addressModalOpen,
        setAddressModalOpen,
        isCartDrawerOpen,
        setIsCartDrawerOpen,
        activeOrder,
        placeQuickOrder,
        isLoadingCatalog,
        catalogCount,
        connectedSource,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error("useApp must be used within an AppProvider");
  return context;
};
