import { Link } from "@tanstack/react-router";
import type { JSX } from "react";

const headerControlClass =
  "rounded-full border border-border bg-secondary/60 px-5 py-2 font-display text-sm tracking-widest text-secondary-foreground uppercase backdrop-blur transition-colors hover:bg-secondary";

type SiteHeaderProps = Readonly<{
  isSessionPending: boolean;
  signedInEmail: string | undefined;
  onSignOut: () => void;
  children: Readonly<JSX.Element>;
}>;

const SessionControls = ({ signedInEmail, onSignOut }: Readonly<{ signedInEmail: string | undefined; onSignOut: () => void }>): JSX.Element =>
  signedInEmail === undefined ? (
    <Link to="/sign-in" className={headerControlClass}>
      Sign in
    </Link>
  ) : (
    <>
      <span className="text-sm text-muted-foreground">{signedInEmail}</span>
      <button type="button" className={headerControlClass} onClick={onSignOut}>
        Sign out
      </button>
    </>
  );

export const SiteHeader = ({ isSessionPending, signedInEmail, onSignOut, children }: SiteHeaderProps): JSX.Element => (
  <header className="fixed top-4 right-4 z-10 flex items-center gap-4">
    {isSessionPending ? undefined : <SessionControls signedInEmail={signedInEmail} onSignOut={onSignOut} />}
    {children}
  </header>
);
