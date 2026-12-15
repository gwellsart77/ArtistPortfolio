import { useEffect, useState, useMemo } from "react";
import { useLocation, useSearch } from "wouter";
import AdminLayout from "@/components/AdminLayout";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";

import {
  UploadCloud, Package, Settings, Mail, RefreshCcw, Shield, Globe,
} from "lucide-react";

// Only the Overview and three settings screens live here now. The other old tabs
// (artwork, shop, colors, fake analytics, help...) could not be reached from the menu;
// they were removed 2026-12-15 (see docs/project/DECISIONS.md) and are in git history.
const DASHBOARD_TABS = ["dashboard", "stripe-config", "email-config", "invoice-settings"];

export default function AdminDashboard() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const search = useSearch();
  const searchParams = new URLSearchParams(search);
  const requestedTab = searchParams.get("tab") || "dashboard";
  // Old links (?tab=artwork, ?returnTab=..., ?tab=api-configuration) land on the Overview
  const activeTab = DASHBOARD_TABS.includes(requestedTab) ? requestedTab : "dashboard";

  // Verify session against server on mount
  useEffect(() => {
    fetch("/api/admin/verify-session", { credentials: "include" })
      .then((res) => {
        if (res.status === 401 || res.status === 403) { // only a real "not signed in" logs out (not a busy server, 429)
          sessionStorage.removeItem("admin_authenticated");
          setLocation("/admin/login");
          toast({
            title: "Authentication required",
            description: "You must log in to access this page",
            variant: "destructive",
          });
        }
      })
      .catch(() => {
        // Network error — fall back to sessionStorage check
        if (sessionStorage.getItem("admin_authenticated") !== "true") {
          setLocation("/admin/login");
        }
      });
  }, [setLocation, toast]);

  // Real numbers for the overview
  const { data: orders = [] } = useQuery<any[]>({ queryKey: ["/api/admin/orders"] });
  const { data: allArtworks = [] } = useQuery<any[]>({ queryKey: ["/api/artworks"] });
  const { data: allProducts = [] } = useQuery<any[]>({ queryKey: ["/api/products"] });
  const { data: messages = [] } = useQuery<any[]>({ queryKey: ["/api/admin/messages"] });
  const { data: commissionRequests = [] } = useQuery<any[]>({ queryKey: ["/api/admin/commission/requests"] });
  const thirtyDaysAgo = useMemo(() => Date.now() - 30 * 24 * 60 * 60 * 1000, []);
  const orderList = Array.isArray(orders) ? orders : [];
  const recentOrdersCount = orderList.filter((o: any) => new Date(o.createdAt).getTime() >= thirtyDaysAgo).length;
  const recentMessages = (Array.isArray(messages) ? messages : []).filter((m: any) => new Date(m.createdAt).getTime() >= thirtyDaysAgo);
  const pendingCommissions = (Array.isArray(commissionRequests) ? commissionRequests : []).filter((r: any) => (r.status || "pending") === "pending");
  const pendingOrders = orderList.filter((o: any) => ["pending", "processing"].includes(String(o.status).toLowerCase()));
  const availableArtworks = (Array.isArray(allArtworks) ? allArtworks : []).filter((a: any) => a.status === "available");
  const soldArtworks = (Array.isArray(allArtworks) ? allArtworks : []).filter((a: any) => a.status === "sold");
  const fmtDate = (d: string) => (d ? new Date(d).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "");

  return (
    <AdminLayout>
        <div>
          {/* Dashboard Tab */}
          {activeTab === "dashboard" && (
            <div className="space-y-8">
              <div>
                <h1 className="font-serif text-3xl md:text-4xl">Overview</h1>
                <p className="text-sm text-[#6e6a63] mt-1">What's happening on gabewells.com.</p>
              </div>

              {/* Numbers */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: "Artworks", value: allArtworks.length, sub: `${availableArtworks.length} available · ${soldArtworks.length} sold`, href: "/admin/manage" },
                  { label: "Shop products", value: allProducts.length, sub: "in the shop", href: "/admin/manage-products" },
                  { label: "Orders to handle", value: pendingOrders.length, sub: `${recentOrdersCount} in the last 30 days`, href: "/admin/orders" },
                  { label: "New messages", value: recentMessages.length, sub: "last 30 days", href: "/admin/messages" },
                ].map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    onClick={() => setLocation(c.href)}
                    className="text-left bg-white border border-[#e3e0da] rounded-lg p-4 hover:border-[#1b1a18] transition-colors"
                  >
                    <p className="text-[11px] uppercase tracking-[0.14em] text-[#6e6a63]">{c.label}</p>
                    <p className="mt-2 text-3xl tabular-nums">{c.value}</p>
                    <p className="mt-1 text-xs text-[#6e6a63]">{c.sub}</p>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Latest messages */}
                <div className="lg:col-span-2 bg-white border border-[#e3e0da] rounded-lg">
                  <div className="flex items-center justify-between px-5 py-4 border-b border-[#e3e0da]">
                    <h2 className="font-serif text-2xl">Latest messages</h2>
                    <button type="button" onClick={() => setLocation("/admin/messages")} className="text-xs uppercase tracking-[0.14em] text-[#6e6a63] hover:text-[#1b1a18]">
                      Open inbox
                    </button>
                  </div>
                  {messages.length === 0 ? (
                    <p className="px-5 py-8 text-sm text-[#6e6a63]">No messages yet.</p>
                  ) : (
                    <ul className="divide-y divide-[#e3e0da]">
                      {messages.slice(0, 5).map((m: any) => (
                        <li key={m.id}>
                          <button type="button" onClick={() => setLocation(`/admin/messages#m${m.id}`)} className="w-full text-left px-5 py-3 hover:bg-[#f7f6f3]">
                            <div className="flex items-baseline justify-between gap-4">
                              <p className="text-sm font-medium truncate">{m.name} · <span className="font-normal text-[#3d3a35]">{m.subject}</span></p>
                              <span className="text-xs text-[#6e6a63] shrink-0">{fmtDate(m.createdAt)}</span>
                            </div>
                            <p className="text-xs text-[#6e6a63] truncate mt-0.5">{m.message}</p>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Quick actions + to-do */}
                <div className="space-y-6">
                  <div className="bg-white border border-[#e3e0da] rounded-lg p-5">
                    <h2 className="font-serif text-2xl mb-3">Quick actions</h2>
                    <div className="space-y-2">
                      <Button className="w-full justify-start rounded-md" onClick={() => setLocation("/admin/upload")}>
                        <UploadCloud className="h-4 w-4 mr-2" /> Upload artwork
                      </Button>
                      <Button variant="outline" className="w-full justify-start rounded-md" onClick={() => setLocation("/admin/manage")}>
                        <Package className="h-4 w-4 mr-2" /> Mark a painting sold
                      </Button>
                      <Button variant="outline" className="w-full justify-start rounded-md" onClick={() => setLocation("/admin/settings/homepage")}>
                        <Settings className="h-4 w-4 mr-2" /> Edit website pages
                      </Button>
                      <Button variant="outline" className="w-full justify-start rounded-md" onClick={() => setLocation("/admin/messages")}>
                        <Mail className="h-4 w-4 mr-2" /> Read messages
                      </Button>
                    </div>
                  </div>
                  <div className="bg-white border border-[#e3e0da] rounded-lg p-5">
                    <h2 className="font-serif text-2xl mb-3">To do</h2>
                    <ul className="text-sm -mx-2">
                      {[
                        { label: "Orders to handle", value: String(pendingOrders.length), href: "/admin/orders" },
                        { label: "Commission requests waiting", value: String(pendingCommissions.length), href: "/admin/commission-requests" },
                        { label: "Latest order", value: orderList[0] ? fmtDate(orderList[0].createdAt) : "none yet", href: "/admin/orders" },
                      ].map((row) => (
                        <li key={row.label}>
                          <button type="button" onClick={() => setLocation(row.href)} className="w-full flex justify-between rounded-md px-2 py-1.5 hover:bg-[#f7f6f3]">
                            <span>{row.label}</span>
                            <span className="tabular-nums text-[#6e6a63]">{row.value}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Invoice Settings Tab */}
          {activeTab === "invoice-settings" && (
            <InvoiceSettingsSection />
          )}

          {/* Stripe Configuration Tab */}
          {activeTab === "stripe-config" && (
            <StripeConfigSection />
          )}

          {/* Email Configuration Tab */}
          {activeTab === "email-config" && (
            <EmailConfigSection />
          )}


        </div>
    </AdminLayout>
  );
}

// Stripe Configuration Component
const stripeSchema = z.object({
  stripePublicKey: z.string().min(1, "Stripe public key is required"),
  stripeSecretKey: z.string().min(1, "Stripe secret key is required"),
});

function StripeConfigSection() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [, navigate] = useLocation();
  const [activeTab, setActiveTab] = useState("stripe-config");

  const { data: stripeConfig, isLoading } = useQuery({
    queryKey: ["/api/admin/stripe-config"],
    retry: false,
  });

  const form = useForm({
    resolver: zodResolver(stripeSchema),
    defaultValues: {
      stripePublicKey: "",
      stripeSecretKey: "",
    },
  });

  useEffect(() => {
    if (stripeConfig) {
      form.reset({
        stripePublicKey: (stripeConfig as any).stripePublicKey || "",
        stripeSecretKey: (stripeConfig as any).stripeSecretKey || "",
      });
    }
  }, [stripeConfig, form]);

  const saveStripeConfig = useMutation({
    mutationFn: async (data: z.infer<typeof stripeSchema>) => {
      return apiRequest("POST", "/api/admin/stripe-config", data);
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Stripe configuration saved successfully!",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/stripe-config"] });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to save Stripe configuration",
        variant: "destructive",
      });
    },
  });

  const testStripeConnection = useMutation({
    mutationFn: async () => {
      return apiRequest("POST", "/api/admin/stripe-test", {});
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Stripe connection test successful!",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Connection Failed",
        description: error.message || "Failed to connect to Stripe",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: z.infer<typeof stripeSchema>) => {
    saveStripeConfig.mutate(data);
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-serif text-3xl md:text-4xl">Payment Processing Configuration</h1>
          <p className="text-gray-600">Loading configuration...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="font-serif text-3xl md:text-4xl">Payment Processing Configuration</h1>
          <p className="text-gray-600">Configure Stripe for payment processing</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Stripe API Configuration</CardTitle>
          <CardDescription>
            Configure your Stripe API keys to enable payment processing for your online store.
            You can find your API keys in your Stripe Dashboard under Developers → API keys.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <FormField
                control={form.control}
                name="stripePublicKey"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Stripe Publishable Key</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        placeholder="pk_test_..."
                        type="text"
                      />
                    </FormControl>
                    <FormMessage />
                    <p className="text-sm text-gray-500">
                      Your publishable key (starts with pk_). This is safe to use in frontend code.
                    </p>
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="stripeSecretKey"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Stripe Secret Key</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        placeholder="sk_test_..."
                        type="password"
                      />
                    </FormControl>
                    <FormMessage />
                    <p className="text-sm text-gray-500">
                      Your secret key (starts with sk_). Keep this secure and never share it publicly.
                    </p>
                  </FormItem>
                )}
              />

              <div className="flex gap-4">
                <Button 
                  type="submit" 
                  disabled={saveStripeConfig.isPending}
                  className="flex items-center gap-2"
                >
                  {saveStripeConfig.isPending ? (
                    <>
                      <RefreshCcw className="w-4 h-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Shield className="w-4 h-4" />
                      Save Configuration
                    </>
                  )}
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  onClick={() => testStripeConnection.mutate()}
                  disabled={testStripeConnection.isPending || !(stripeConfig as any)?.stripeSecretKey}
                  className="flex items-center gap-2"
                >
                  {testStripeConnection.isPending ? (
                    <>
                      <RefreshCcw className="w-4 h-4 animate-spin" />
                      Testing...
                    </>
                  ) : (
                    <>
                      <Globe className="w-4 h-4" />
                      Test Connection
                    </>
                  )}
                </Button>
              </div>
            </form>
          </Form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Setup Instructions</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="text-sm space-y-2">
            <p><strong>1. Get your Stripe API keys:</strong></p>
            <ul className="list-disc list-inside ml-4 space-y-1">
              <li>Go to <a href="https://dashboard.stripe.com/apikeys" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">dashboard.stripe.com/apikeys</a></li>
              <li>Copy your "Publishable key" (starts with pk_)</li>
              <li>Copy your "Secret key" (starts with sk_)</li>
            </ul>
            
            <p className="mt-4"><strong>2. Configure webhooks (optional):</strong></p>
            <ul className="list-disc list-inside ml-4 space-y-1">
              <li>Go to Webhooks in your Stripe Dashboard</li>
              <li>Add endpoint: your-domain.com/api/stripe/webhook</li>
              <li>Select events: payment_intent.succeeded, payment_intent.payment_failed</li>
            </ul>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// Email Configuration Component
const emailSchema = z.object({
  smtpHost: z.string().min(1, "SMTP host is required"),
  smtpPort: z.number().min(1, "SMTP port is required"),
  smtpUser: z.string().min(1, "SMTP username is required"),
  smtpPassword: z.string().min(1, "SMTP password is required"),
  fromEmail: z.string().email("Valid email address is required"),
  fromName: z.string().min(1, "From name is required"),
});

function EmailConfigSection() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [, navigate] = useLocation();

  const { data: emailConfig, isLoading } = useQuery({
    queryKey: ["/api/admin/email-config"],
    retry: false,
  });

  const form = useForm({
    resolver: zodResolver(emailSchema),
    defaultValues: {
      smtpHost: "",
      smtpPort: 587,
      smtpUser: "",
      smtpPassword: "",
      fromEmail: "",
      fromName: "",
    },
  });

  useEffect(() => {
    if (emailConfig) {
      form.reset({
        smtpHost: emailConfig.smtpHost || "",
        smtpPort: emailConfig.smtpPort || 587,
        smtpUser: emailConfig.smtpUser || "",
        smtpPassword: emailConfig.smtpPassword || "",
        fromEmail: emailConfig.fromEmail || "",
        fromName: emailConfig.fromName || "",
      });
    }
  }, [emailConfig, form]);

  const saveEmailConfig = useMutation({
    mutationFn: async (data: z.infer<typeof emailSchema>) => {
      return apiRequest("POST", "/api/admin/email-config", data);
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Email configuration saved successfully!",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/email-config"] });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to save email configuration",
        variant: "destructive",
      });
    },
  });

  const testEmailConnection = useMutation({
    mutationFn: async () => {
      return apiRequest("POST", "/api/admin/email-test", {});
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Email connection test successful!",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Connection Failed",
        description: error.message || "Failed to connect to email server",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: z.infer<typeof emailSchema>) => {
    saveEmailConfig.mutate(data);
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-serif text-3xl md:text-4xl">Email Configuration</h1>
          <p className="text-gray-600">Loading configuration...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="font-serif text-3xl md:text-4xl">Email Configuration</h1>
          <p className="text-gray-600">Configure SMTP settings for email delivery</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>SMTP Configuration</CardTitle>
          <CardDescription>
            Configure your SMTP settings to enable email notifications and responses.
            You can use services like Gmail, SendGrid, Mailgun, or your hosting provider's SMTP.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <FormField
                  control={form.control}
                  name="smtpHost"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>SMTP Host</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          placeholder="smtp.gmail.com"
                          type="text"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="smtpPort"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>SMTP Port</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          placeholder="587"
                          type="number"
                          onChange={(e) => field.onChange(parseInt(e.target.value) || 587)}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <FormField
                  control={form.control}
                  name="smtpUser"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>SMTP Username</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          placeholder="your-email@gmail.com"
                          type="text"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="smtpPassword"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>SMTP Password</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          placeholder="Your password or app password"
                          type="password"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <FormField
                  control={form.control}
                  name="fromEmail"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>From Email Address</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          placeholder="noreply@yourdomain.com"
                          type="email"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="fromName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>From Name</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          placeholder="Your Artist Name"
                          type="text"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="flex gap-4">
                <Button 
                  type="submit" 
                  disabled={saveEmailConfig.isPending}
                  className="flex items-center gap-2"
                >
                  {saveEmailConfig.isPending ? (
                    <>
                      <RefreshCcw className="w-4 h-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Mail className="w-4 h-4" />
                      Save Configuration
                    </>
                  )}
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  onClick={() => testEmailConnection.mutate()}
                  disabled={testEmailConnection.isPending || !emailConfig?.smtpHost}
                  className="flex items-center gap-2"
                >
                  {testEmailConnection.isPending ? (
                    <>
                      <RefreshCcw className="w-4 h-4 animate-spin" />
                      Testing...
                    </>
                  ) : (
                    <>
                      <Globe className="w-4 h-4" />
                      Test Connection
                    </>
                  )}
                </Button>
              </div>
            </form>
          </Form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Popular SMTP Providers</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="text-sm space-y-4">
            <div>
              <p><strong>Gmail:</strong></p>
              <ul className="list-disc list-inside ml-4 space-y-1">
                <li>Host: smtp.gmail.com, Port: 587</li>
                <li>Enable 2-factor auth and use an App Password</li>
              </ul>
            </div>
            
            <div>
              <p><strong>SendGrid:</strong></p>
              <ul className="list-disc list-inside ml-4 space-y-1">
                <li>Host: smtp.sendgrid.net, Port: 587</li>
                <li>Username: apikey, Password: Your SendGrid API Key</li>
              </ul>
            </div>

            <div>
              <p><strong>Mailgun:</strong></p>
              <ul className="list-disc list-inside ml-4 space-y-1">
                <li>Host: smtp.mailgun.org, Port: 587</li>
                <li>Use your Mailgun domain credentials</li>
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// Invoice Settings Schema
const invoiceSettingsSchema = z.object({
  companyName: z.string().min(1, "Company name is required"),
  companyTagline: z.string().optional(),
  companyEmail: z.string().email("Valid email is required"),
  companyAddress: z.string().optional(),
  companyPhone: z.string().optional(),
  footerMessage: z.string().optional(),
  invoiceTitle: z.string().min(1, "Invoice title is required"),
  itemsTitle: z.string().min(1, "Items section title is required"),
});

function InvoiceSettingsSection() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: invoiceSettings, isLoading } = useQuery({
    queryKey: ["/api/admin/invoice-settings"],
    retry: false,
  });

  const form = useForm({
    resolver: zodResolver(invoiceSettingsSchema),
    defaultValues: {
      companyName: "Gabe Wells Art",
      companyTagline: "Artist & Creative Professional",
      companyEmail: "gwellsart@gmail.com",
      companyAddress: "",
      companyPhone: "",
      footerMessage: "Thank you for your business!",
      invoiceTitle: "Invoice Details",
      itemsTitle: "Order Items",
    },
  });

  useEffect(() => {
    if (invoiceSettings) {
      form.reset({
        companyName: (invoiceSettings as any).companyName || "Gabe Wells Art",
        companyTagline: (invoiceSettings as any).companyTagline || "Artist & Creative Professional", 
        companyEmail: (invoiceSettings as any).companyEmail || "gwellsart@gmail.com",
        companyAddress: (invoiceSettings as any).companyAddress || "",
        companyPhone: (invoiceSettings as any).companyPhone || "",
        footerMessage: (invoiceSettings as any).footerMessage || "Thank you for your business!",
        invoiceTitle: (invoiceSettings as any).invoiceTitle || "Invoice Details",
        itemsTitle: (invoiceSettings as any).itemsTitle || "Order Items",
      });
    }
  }, [invoiceSettings, form]);

  const saveInvoiceSettings = useMutation({
    mutationFn: async (data: z.infer<typeof invoiceSettingsSchema>) => {
      return apiRequest("POST", "/api/admin/invoice-settings", data);
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Invoice settings saved successfully!",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/invoice-settings"] });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to save invoice settings",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: z.infer<typeof invoiceSettingsSchema>) => {
    saveInvoiceSettings.mutate(data);
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-gray-200 rounded w-1/3"></div>
          <div className="h-4 bg-gray-200 rounded w-2/3"></div>
          <div className="space-y-3">
            <div className="h-10 bg-gray-200 rounded"></div>
            <div className="h-10 bg-gray-200 rounded"></div>
            <div className="h-10 bg-gray-200 rounded"></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl md:text-4xl">Invoice Settings</h1>
        <p className="text-gray-600">Customize your invoice template and branding</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Invoice Template Customization</CardTitle>
          <CardDescription>
            Customize the text and information that appears on your invoices
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <FormField
                  control={form.control}
                  name="companyName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Company Name</FormLabel>
                      <FormControl>
                        <Input 
                          placeholder="Your business name" 
                          {...field} 
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="companyTagline"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Company Tagline</FormLabel>
                      <FormControl>
                        <Input 
                          placeholder="Artist & Creative Professional" 
                          {...field} 
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="companyEmail"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Company Email</FormLabel>
                      <FormControl>
                        <Input 
                          type="email"
                          placeholder="your@email.com" 
                          {...field} 
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="companyPhone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Company Phone (Optional)</FormLabel>
                      <FormControl>
                        <Input 
                          placeholder="(555) 123-4567" 
                          {...field} 
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="companyAddress"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Company Address (Optional)</FormLabel>
                    <FormControl>
                      <Textarea 
                        placeholder="123 Main St, City, State 12345" 
                        {...field} 
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <FormField
                  control={form.control}
                  name="invoiceTitle"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Invoice Section Title</FormLabel>
                      <FormControl>
                        <Input 
                          placeholder="Invoice Details" 
                          {...field} 
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="itemsTitle"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Items Section Title</FormLabel>
                      <FormControl>
                        <Input 
                          placeholder="Order Items" 
                          {...field} 
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="footerMessage"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Footer Message</FormLabel>
                    <FormControl>
                      <Textarea 
                        placeholder="Thank you for your business!" 
                        {...field} 
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="flex justify-end space-x-4">
                <Button 
                  type="button" 
                  variant="outline"
                  onClick={() => window.history.back()}
                >
                  Cancel
                </Button>
                <Button 
                  type="submit"
                  disabled={saveInvoiceSettings.isPending}
                >
                  {saveInvoiceSettings.isPending ? (
                    <>
                      <span className="mr-2 inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"></span>
                      Saving...
                    </>
                  ) : (
                    "Save Invoice Settings"
                  )}
                </Button>
              </div>
            </form>
          </Form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Preview</CardTitle>
          <CardDescription>
            This is how your company information will appear on invoices
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="border rounded-lg p-6 bg-gray-50">
            <div className="space-y-2">
              <div className="text-lg font-bold">{form.watch("companyName")}</div>
              {form.watch("companyTagline") && (
                <div className="text-sm text-gray-600">{form.watch("companyTagline")}</div>
              )}
              <div className="text-sm">{form.watch("companyEmail")}</div>
              {form.watch("companyPhone") && (
                <div className="text-sm">{form.watch("companyPhone")}</div>
              )}
              {form.watch("companyAddress") && (
                <div className="text-sm text-gray-600 whitespace-pre-line">
                  {form.watch("companyAddress")}
                </div>
              )}
            </div>
            <div className="mt-6 pt-4 border-t">
              <div className="text-base font-semibold">{form.watch("invoiceTitle")}</div>
              <div className="mt-2 text-base font-semibold">{form.watch("itemsTitle")}</div>
            </div>
            {form.watch("footerMessage") && (
              <div className="mt-6 pt-4 border-t text-sm text-gray-600">
                {form.watch("footerMessage")}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}