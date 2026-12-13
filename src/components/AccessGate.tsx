// src/components/AccessGate.tsx
// The three doors between an account and the app, each of which says what it is
// waiting for. A gate that only says "no" leaves somebody stuck; every one of
// these names the thing that opens it.
import type { AccessState } from "../api";
import { EmptyState, WelcomeNote } from "./shared";

export type GateKind = "unavailable" | "suspended" | "circle-first";

/**
 * What the app shows instead of itself. `unavailable` and `suspended` replace
 * everything, because there is nothing an account in either state may read;
 * `circle-first` replaces only the surfaces that need a circle, since Circles is
 * exactly where the member is being sent.
 */
export function AccessGate({
  kind,
  access,
  memberName,
  onOpenCircles,
  onLogOut,
}: {
  kind: GateKind;
  access: AccessState;
  memberName?: string | null;
  onOpenCircles: () => void;
  onLogOut: () => void;
}) {
  if (kind === "unavailable") {
    // Anybody who can sign in is a member, so this is not a refusal — it is the
    // app admitting it could not read the account's standing, which is usually
    // a moment's trouble rather than anything about the member.
    return (
      <EmptyState glyph="↻" title="Unable to verify account access">
        <p>
          Reload the page to check your account status.
        </p>
        <button className="btn btn-primary" onClick={() => window.location.reload()}>
          Reload
        </button>
        <p className="card-meta">
          If the issue continues, sign out and sign in again or contact an administrator.
        </p>
        <button className="btn-text" onClick={onLogOut}>
          Sign out
        </button>
      </EmptyState>
    );
  }

  if (kind === "suspended") {
    return (
      <EmptyState glyph="⏸" title="This account is paused">
        <p>
          An administrator has suspended this account. Shared content is retained.
        </p>
        <button className="btn-text" onClick={onLogOut}>
          Sign out
        </button>
      </EmptyState>
    );
  }

  return (
    <>
      {/* Somebody held at this door has just arrived, and this is the only screen
          they can read — so the greeting belongs here. */}
      <WelcomeNote memberName={memberName} />
      <EmptyState glyph="◎" title="Join a circle to get started">
        <p>
          Join a circle or accept an invitation to access its shared content and categories.
        </p>
        {!access.canCreateCircle && (
          <p className="card-meta">
            {access.trustedInDays > 0
              ? `You can start a circle of your own in ${access.trustedInDays} ${
                  access.trustedInDays === 1 ? "day" : "days"
                } — new accounts join one first.`
              : "After joining a circle, you can create your own."}
          </p>
        )}
        <button className="btn btn-primary" onClick={onOpenCircles}>
          Find a circle
        </button>
      </EmptyState>
    </>
  );
}

/**
 * Why the "+ Start a circle" button just said no. Shown as a note rather than
 * hiding the button, because a member who cannot find the button assumes the app
 * is broken, whereas one who is told the date waits.
 *
 * Every branch names something the member can actually do, and the first one it
 * names is the fast one: being let into a circle earns the account its own
 * straight away, so joining one is worth more than waiting out the days. There
 * used to be a branch asking them to confirm their email, and it was both first
 * and wrong: an unconfirmed account cannot sign in at all, so anybody reading this
 * has already confirmed — and it was shown on an answer the server could not
 * reliably read, so a member an admin had vouched for was still sent looking for
 * an email nothing had sent them.
 */
export function CircleTrustNote({ access }: { access: AccessState }) {
  if (access.circleCount === 0) {
    return (
      <p className="form-note">
        Join a circle before creating one.
      </p>
    );
  }
  return (
    <p className="form-note">
      Join an open circle or request approval from a circle owner. Membership in Discover does not count toward this requirement.{" "}
      {access.trustedInDays > 0
        ? `Otherwise an account can start circles ${access.trustedAfterDays} days after it is made; yours can in ${access.trustedInDays} ${access.trustedInDays === 1 ? "day" : "days"}.`
        : "Your account is eligible. Try again shortly."}{" "}
      An admin can also vouch for your account at any point.
    </p>
  );
}
