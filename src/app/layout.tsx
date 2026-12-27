import "@fontsource-variable/figtree/wght.css";
import "@fontsource-variable/shantell-sans/wght.css";
import type { Metadata, Viewport } from "next";
import { ThemeScript } from "@/features/theme/theme-script";
import { APP_NAME } from "@/lib/app-config";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s | ${APP_NAME}` },
  description: "Una agenda para dos.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body>{children}</body>
    </html>
  );
}
