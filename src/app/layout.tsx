import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster as Sonner } from "sonner";
import { ThemeProvider } from "@/components/arena/ThemeProvider";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  // Sem preload: em hospedagem estática o link de preload às vezes não é
  // aproveitado pelo navegador (aviso de console no Firefox). A fonte continua
  // carregando normalmente via CSS quando o texto renderiza.
  preload: false,
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  preload: false,
});

export const metadata: Metadata = {
  title: "Noite de Jogos — jogos online com amigos",
  description:
    "Jogue Sinuca, Termo, Jogo da Velha, Forca, Adedonha, Batalha Naval, Sudoku e Caça-Palavras online com até 12 amigos. Salas com código, ranking competitivo e espectadores.",
  keywords: [
    "jogos online",
    "sinuca online",
    "termo",
    "jogo da velha",
    "forca",
    "adedonha",
    "batalha naval",
    "sudoku",
    "caça palavras",
    "multiplayer",
  ],
  authors: [{ name: "Noite de Jogos" }],
  openGraph: {
    title: "Noite de Jogos — jogos online com amigos",
    description:
      "Oito jogos, salas com código, ranking competitivo e partidas ao vivo para assistir.",
    siteName: "Noite de Jogos",
    type: "website",
    locale: "pt_BR",
  },
  twitter: {
    card: "summary_large_image",
    title: "Noite de Jogos — jogos online com amigos",
    description: "Oito jogos online para jogar com até 12 amigos.",
  },
};

export const viewport: Viewport = {
  themeColor: "#080b0a",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      suppressHydrationWarning
      // As variáveis de fonte precisam ficar no <html>: o preflight do Tailwind
      // aplica --default-font-family no <html>, e antes desta correção a
      // variável só existia no <body> — a Geist nunca era aplicada ao texto.
      className={`${geistSans.variable} ${geistMono.variable}`}
    >
      <head>
        <Script
          src={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/firebase-config.js`}
          strategy="beforeInteractive"
        />
      </head>
      <body className="antialiased bg-background text-foreground">
        <ThemeProvider>{children}</ThemeProvider>
        <Sonner position="top-center" richColors closeButton />
      </body>
    </html>
  );
}
