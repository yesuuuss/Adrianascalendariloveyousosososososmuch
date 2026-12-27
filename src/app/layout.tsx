import "@fontsource-variable/figtree/wght.css";
import "@fontsource-variable/shantell-sans/wght.css";
import type { Metadata, Viewport } from "next";
import { ThemeScript } from "@/features/theme/theme-script";
import { APP_NAME } from "@/lib/app-config";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s | ${APP_NAME}` },
  description: "A planner for two.",
  robots: { index: false, follow: false },
  icons: { icon: "/icon-192.png", apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "default" },
};

export const viewport: Viewport = { viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // Browsers must never translate what the two of you write.
    <html lang="en" translate="no" suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body>{children}</body>
    </html>
  );
}
