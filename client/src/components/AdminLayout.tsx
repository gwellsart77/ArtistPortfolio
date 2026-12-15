import { Suspense, useEffect, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { adminLogout } from "@/lib/admin-auth";
import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard, Image, Upload, Package, FileText, Settings,
  Inbox, MessageSquare, SlidersHorizontal, Mail, Home,
  BarChart3, CreditCard, Send, Printer, Truck,
  Shield, HelpCircle, ExternalLink, LogOut, Menu, X, ChevronDown,
} from "lucide-react";

interface AdminLayoutProps {
  children: React.ReactNode;
  /** Page title shown above the content. Leave empty for pages that draw their own header. */
  title?: string;
  description?: string;
}

interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
}

interface NavGroup {
  label?: string;
  /** Closed by default; opens by itself when one of its pages is showing. */
  collapsible?: boolean;
  items: NavItem[];
}

/**
 * One menu for the whole admin. Every link here goes to a page that exists.
 * Simplified 2026-12-15 (26 links → 15 visible): one link per job, buttons that already
 * sit inside a page (Add product, the old API-keys hub, five page-settings links) were
 * folded in, and tools Gabe doesn't use yet sit under "More settings" (closed by default).
 */
export const ADMIN_NAV: NavGroup[] = [
  { items: [{ label: "Overview", href: "/admin/dashboard", icon: LayoutDashboard }] },
  {
    label: "Artwork",
    items: [
      { label: "Gallery", href: "/admin/manage", icon: Image },
      { label: "Upload artwork", href: "/admin/upload", icon: Upload },
    ],
  },
  {
    label: "Shop",
    items: [
      { label: "Shop products", href: "/admin/manage-products", icon: Package },
      { label: "Orders", href: "/admin/orders", icon: FileText },
    ],
  },
  {
    label: "Messages",
    items: [
      { label: "Inbox", href: "/admin/messages", icon: Inbox },
      { label: "Commission requests", href: "/admin/commission-requests", icon: MessageSquare },
    ],
  },
  {
    label: "Website",
    items: [
      { label: "Website pages", href: "/admin/settings/homepage", icon: Home },
      { label: "Visitor stats", href: "/admin/analytics-settings", icon: BarChart3 },
    ],
  },
  {
    label: "Settings",
    items: [
      { label: "Shop & shipping", href: "/admin/shop-settings", icon: Settings },
      { label: "Commissions", href: "/admin/commission-settings", icon: SlidersHorizontal },
      { label: "Payments (Stripe)", href: "/admin/dashboard?tab=stripe-config", icon: CreditCard },
      { label: "Email sending", href: "/admin/dashboard?tab=email-config", icon: Send },
      { label: "Password & 2-step", href: "/admin/account-security", icon: Shield },
      { label: "Help", href: "/admin/help-guides/getting-started", icon: HelpCircle },
    ],
  },
  {
    label: "More settings",
    collapsible: true,
    items: [
      { label: "Email templates", href: "/admin/email-templates", icon: Mail },
      { label: "Invoice details", href: "/admin/dashboard?tab=invoice-settings", icon: FileText },
      { label: "Printful (prints)", href: "/admin/printful-settings", icon: Printer },
      { label: "Drop shipping", href: "/admin/dropshipping", icon: Truck },
    ],
  },
];

function isItemActive(href: string, path: string, search: string): boolean {
  const [hrefPath = "", hrefQuery = ""] = href.split("?");
  const hrefTab = new URLSearchParams(hrefQuery).get("tab");
  const currentTab = new URLSearchParams(search).get("tab");
  if (hrefPath === "/admin/dashboard") {
    if (path !== "/admin/dashboard" && path !== "/admin") return false;
    return (hrefTab || null) === (currentTab || null);
  }
  if (path === hrefPath) return true;
  // Sub-pages: /admin/edit/12 belongs to Gallery, /admin/edit-product/3 to Products, /admin/orders/5 to Orders
  if (hrefPath === "/admin/manage" && path.startsWith("/admin/edit/")) return true;
  if (hrefPath === "/admin/manage-products" && path === "/admin/add-product") return true;
  if (hrefPath === "/admin/settings/homepage" && path.startsWith("/admin/settings/")) return true;
  if (hrefPath === "/admin/commission-settings" && path === "/admin/commission-categories") return true;
  if (hrefPath === "/admin/printful-settings" && path === "/admin/import-gooten-product") return true;
  if (hrefPath === "/admin/manage-products" && path.startsWith("/admin/edit-product/")) return true;
  if (hrefPath === "/admin/orders" && path.startsWith("/admin/orders/")) return true;
  if (hrefPath.startsWith("/admin/help-guides") && path.startsWith("/admin/help-guides")) return true;
  return false;
}

export default function AdminLayout({ children, title, description }: AdminLayoutProps) {
  const [location, navigate] = useLocation();
  const search = useSearch();
  const [menuOpen, setMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  // The "signed in" flag lives in sessionStorage, which is per browser tab. Several older pages
  // check only that flag, so a new tab (or a bookmark) bounced to the login page even though the
  // server session was still valid. Ask the server once when the flag is missing, then show the page.
  const [sessionReady, setSessionReady] = useState(
    () => typeof window !== "undefined" && sessionStorage.getItem("admin_authenticated") === "true",
  );
  useEffect(() => {
    if (sessionReady) return;
    let cancelled = false;
    fetch("/api/admin/verify-session", { credentials: "include" })
      .then((res) => {
        if (cancelled) return;
        if (res.status === 401 || res.status === 403) {
          navigate("/admin/login");
          return;
        }
        // Signed in, or the server is just busy (429/5xx): show the page. The server still
        // refuses every admin API call without a valid session, so this opens nothing.
        if (res.ok) sessionStorage.setItem("admin_authenticated", "true");
        setSessionReady(true);
      })
      .catch(() => {
        if (!cancelled) setSessionReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionReady, navigate]);

  useEffect(() => {
    setMenuOpen(false);
  }, [location, search]);

  const handleLogout = async () => {
    await adminLogout();
    navigate("/admin/login");
  };

  const nav = (
    <nav className="px-3 py-4 space-y-5" aria-label="Admin">
      {ADMIN_NAV.map((group, gi) => {
        const groupActive = group.items.some((item) => isItemActive(item.href, location, search));
        const open = !group.collapsible || moreOpen || groupActive;
        return (
        <div key={gi}>
          {group.label && group.collapsible ? (
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              aria-expanded={open}
              className="w-full flex items-center justify-between px-3 mb-1.5 text-[11px] uppercase tracking-[0.14em] text-[#6e6a63] hover:text-[#1b1a18]"
            >
              {group.label}
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
            </button>
          ) : group.label ? (
            <p className="px-3 mb-1.5 text-[11px] uppercase tracking-[0.14em] text-[#6e6a63]">{group.label}</p>
          ) : null}
          {open && (
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const active = isItemActive(item.href, location, search);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors ${
                      active
                        ? "bg-[#1b1a18] text-white"
                        : "text-[#3d3a35] hover:bg-[#efede8] hover:text-[#1b1a18]"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                    <span className="truncate">{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
          )}
        </div>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#f7f6f3] text-[#1b1a18]">
      {/* Top bar */}
      <header className="sticky top-0 z-40 h-14 bg-white/95 backdrop-blur border-b border-[#e3e0da]">
        <div className="h-full px-4 lg:px-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-md hover:bg-[#efede8]"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <Link href="/admin/dashboard" className="flex items-baseline gap-2">
              <span className="font-serif text-2xl leading-none">Gabe Wells</span>
              <span className="text-[11px] uppercase tracking-[0.14em] text-[#6e6a63]">Admin</span>
            </Link>
          </div>
          <div className="flex items-center gap-1">
            <a
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-sm text-[#3d3a35] hover:bg-[#efede8]"
            >
              <ExternalLink className="h-4 w-4" strokeWidth={1.75} />
              <span className="hidden sm:inline">View site</span>
            </a>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-sm text-[#3d3a35] hover:bg-[#efede8]"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.75} />
              <span className="hidden sm:inline">Log out</span>
            </button>
          </div>
        </div>
      </header>

      <div className="flex">
        {/* Sidebar (desktop) */}
        <aside className="hidden lg:block w-60 shrink-0 border-r border-[#e3e0da] bg-white sticky top-14 h-[calc(100vh-3.5rem)] overflow-y-auto">
          {nav}
        </aside>

        {/* Sidebar (phone/tablet drawer) */}
        {menuOpen && (
          <div className="lg:hidden fixed inset-0 top-14 z-30">
            <button className="absolute inset-0 bg-black/30" aria-label="Close menu" onClick={() => setMenuOpen(false)} />
            <aside className="relative w-72 max-w-[85vw] h-full bg-white border-r border-[#e3e0da] overflow-y-auto">{nav}</aside>
          </div>
        )}

        {/* Content */}
        <main id="main-content" className="admin-main flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
          <div className="max-w-6xl mx-auto">
            {title && (
              <div className="mb-6">
                <h1 className="font-serif text-3xl md:text-4xl">{title}</h1>
                {description && <p className="text-sm text-[#6e6a63] mt-1">{description}</p>}
              </div>
            )}
            {/* Admin pages load on demand; keep the menu visible while one loads */}
            <Suspense fallback={<p className="py-24 text-center text-sm text-[#6e6a63]">Loading…</p>}>
              {sessionReady ? children : <p className="py-24 text-center text-sm text-[#6e6a63]">Loading…</p>}
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  );
}
