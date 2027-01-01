import type { JSX } from "react";

export const FactoryHeader = ({ children }: Readonly<{ children: Readonly<JSX.Element> }>): JSX.Element => (
  <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border py-6">
    <a href="/" className="flex items-center gap-3 text-xl font-bold tracking-tight">
      <svg aria-hidden="true" width="32" height="32" viewBox="0 0 32 32" fill="currentColor" className="text-primary">
        <path d="M1 8 16 1l15 7-15 7zM1 12l15 7 15-7v5l-15 7-15-7zM1 21l15 7 15-7v4l-15 7-15-7z" />
      </svg>
      Wizard Factory
    </a>
    <nav className="flex gap-6 text-sm font-medium text-muted-foreground md:ml-auto md:mr-6">
      <a href="/#workflow">How it works</a>
      <a href="/#architecture">Architecture</a>
    </nav>
    {children}
  </header>
);
